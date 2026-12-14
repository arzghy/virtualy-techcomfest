package dashboard

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strconv"

	"virtualy/backend/internal/auth"
)

// maxBodyBytes menampung foto toko/tekstur motif berbentuk data URL.
const maxBodyBytes = 4 << 20

type handler struct {
	repo Repository
}

// Register memasang seluruh route dashboard. requireAuth adalah middleware
// JWT Supabase (auth.Middleware.Handler); semua operasi tulis melewatinya.
func Register(mux *http.ServeMux, repo Repository, requireAuth func(http.Handler) http.Handler) {
	h := &handler{repo: repo}
	protect := func(fn http.HandlerFunc) http.Handler { return requireAuth(fn) }

	mux.HandleFunc("GET /api/v1/stores", h.listStores)
	mux.Handle("POST /api/v1/stores", protect(h.createStore))
	mux.HandleFunc("GET /api/v1/stores/{storeID}", h.getStore)
	mux.Handle("PUT /api/v1/stores/{storeID}", protect(h.updateStore))
	mux.Handle("DELETE /api/v1/stores/{storeID}", protect(h.deleteStore))
	// Hapus PERMANEN (hard delete). Ditolak bila toko sudah punya pesanan.
	mux.Handle("DELETE /api/v1/stores/{storeID}/permanent", protect(h.purgeStore))
	mux.Handle("PUT /api/v1/stores/{storeID}/theme", protect(h.updateTheme))
	mux.Handle("DELETE /api/v1/stores/{storeID}/theme", protect(h.resetTheme))

	mux.HandleFunc("GET /api/v1/stores/{storeID}/products", h.listProducts)
	mux.Handle("POST /api/v1/stores/{storeID}/products", protect(h.createProduct))
	mux.HandleFunc("GET /api/v1/stores/{storeID}/products/{productID}", h.getProduct)
	mux.Handle("PUT /api/v1/stores/{storeID}/products/{productID}", protect(h.updateProduct))
	mux.Handle("DELETE /api/v1/stores/{storeID}/products/{productID}", protect(h.deleteProduct))

	mux.HandleFunc("GET /api/v1/stores/{storeID}/reviews", h.listReviews)
	mux.Handle("POST /api/v1/stores/{storeID}/reviews", protect(h.createReview))
}

// Stores ------------------------------------------------------------------------

func parseStoreQuery(r *http.Request) (StoreQuery, error) {
	values := r.URL.Query()
	query := StoreQuery{Limit: defaultStoreLimit}

	if raw := values.Get("limit"); raw != "" {
		limit, err := strconv.Atoi(raw)
		if err != nil || limit < 1 || limit > maxStoreLimit {
			return query, invalid("limit", "limit harus 1 sampai 500.")
		}
		query.Limit = limit
	}

	rawLat, rawLng := values.Get("lat"), values.Get("lng")
	if rawLat == "" && rawLng == "" {
		if values.Get("radius_m") != "" {
			return query, invalid("radius_m", "radius_m memerlukan lat dan lng.")
		}
		return query, nil
	}
	lat, latErr := strconv.ParseFloat(rawLat, 64)
	lng, lngErr := strconv.ParseFloat(rawLng, 64)
	if latErr != nil || lngErr != nil || !validLngLat(lng, lat) {
		return query, invalid("lat", "lat dan lng harus diisi bersama dengan koordinat yang valid.")
	}
	near := &NearQuery{Lng: lng, Lat: lat, RadiusM: defaultNearRadiusM}
	if raw := values.Get("radius_m"); raw != "" {
		radius, err := strconv.ParseFloat(raw, 64)
		if err != nil || radius <= 0 || radius > maxNearRadiusM {
			return query, invalid("radius_m", "radius_m harus lebih dari 0 dan maksimal 100000 meter.")
		}
		near.RadiusM = radius
	}
	query.Near = near
	return query, nil
}

func (h *handler) listStores(w http.ResponseWriter, r *http.Request) {
	query, err := parseStoreQuery(r)
	if err != nil {
		writeError(w, err)
		return
	}
	stores, err := h.repo.ListStores(r.Context(), query)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"stores": stores})
}

func (h *handler) getStore(w http.ResponseWriter, r *http.Request) {
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return
	}
	store, err := h.repo.GetStore(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"store": store})
}

// updateTheme menyimpan tampilan ruang 3D toko. Hanya pemilik toko.
func (h *handler) updateTheme(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	var theme StoreTheme
	if !decodeJSON(w, r, &theme) {
		return
	}
	if err := theme.Normalize(); err != nil {
		writeError(w, err)
		return
	}
	store, err := h.repo.UpdateStoreTheme(r.Context(), storeID, &theme)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"store": store})
}

// resetTheme mengembalikan ruang 3D toko ke tampilan bawaan.
func (h *handler) resetTheme(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	store, err := h.repo.UpdateStoreTheme(r.Context(), storeID, nil)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"store": store})
}

func (h *handler) createStore(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	var input StoreInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := input.Normalize(); err != nil {
		writeError(w, err)
		return
	}
	store, err := h.repo.CreateStore(r.Context(), user.ID, input)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"store": store})
}

// updateStore mengubah profil toko (nama, foto, fasad, alamat, lokasi).
// Hanya pemilik toko; field yang tidak dikirim mempertahankan nilai lama.
func (h *handler) updateStore(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	current, err := h.repo.GetStore(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	var input StoreUpdateInput
	if !decodeJSON(w, r, &input) {
		return
	}
	merged, err := input.Merge(current)
	if err != nil {
		writeError(w, err)
		return
	}
	store, err := h.repo.UpdateStore(r.Context(), storeID, merged)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"store": store})
}

// deleteStore menonaktifkan toko milik pengguna (soft delete).
func (h *handler) deleteStore(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	if err := h.repo.DeleteStore(r.Context(), storeID); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"deleted": true})
}

// purgeStore menghapus toko milik pengguna secara PERMANEN. Berbeda dari
// deleteStore yang hanya menonaktifkan, baris toko beserta produk dan ulasannya
// hilang. Toko yang punya riwayat pesanan ditolak (ErrStoreHasOrders).
func (h *handler) purgeStore(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	if err := h.repo.PurgeStore(r.Context(), storeID); err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"purged": true})
}

// Products ----------------------------------------------------------------------

func (h *handler) listProducts(w http.ResponseWriter, r *http.Request) {
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return
	}
	products, err := h.repo.ListProducts(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"products": products})
}

func (h *handler) getProduct(w http.ResponseWriter, r *http.Request) {
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return
	}
	productID, ok := pathUUID(w, r, "productID")
	if !ok {
		return
	}
	product, err := h.repo.GetProduct(r.Context(), storeID, productID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"product": product})
}

// requireOwner memastikan pengguna JWT adalah pemilik toko.
func (h *handler) requireOwner(w http.ResponseWriter, r *http.Request) (string, bool) {
	user, ok := currentUser(w, r)
	if !ok {
		return "", false
	}
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return "", false
	}
	ownerID, err := h.repo.StoreOwner(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return "", false
	}
	if ownerID != user.ID {
		writeAPIError(w, http.StatusForbidden, "forbidden", "Hanya pemilik toko yang dapat mengubah produk.", "")
		return "", false
	}
	return storeID, true
}

func (h *handler) createProduct(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	var input ProductInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := input.Normalize(); err != nil {
		writeError(w, err)
		return
	}
	// Foto produk wajib: warna & motif 3D diturunkan darinya dan foto tampil
	// di panel detail produk saat pembeli menekan barang.
	if input.ImageURL == nil {
		writeError(w, invalid("imageUrl", "Foto produk wajib diunggah; warna dan motif diambil dari foto."))
		return
	}
	product, err := h.repo.CreateProduct(r.Context(), storeID, input)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"product": product})
}

func (h *handler) updateProduct(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	productID, ok := pathUUID(w, r, "productID")
	if !ok {
		return
	}
	var input ProductInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := input.Normalize(); err != nil {
		writeError(w, err)
		return
	}
	product, err := h.repo.UpdateProduct(r.Context(), storeID, productID, input)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"product": product})
}

func (h *handler) deleteProduct(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	productID, ok := pathUUID(w, r, "productID")
	if !ok {
		return
	}
	if err := h.repo.DeleteProduct(r.Context(), storeID, productID); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Reviews -----------------------------------------------------------------------

func (h *handler) listReviews(w http.ResponseWriter, r *http.Request) {
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return
	}
	limit := defaultReviewLimit
	if raw := r.URL.Query().Get("limit"); raw != "" {
		parsed, err := strconv.Atoi(raw)
		if err != nil || parsed < 1 || parsed > maxReviewLimit {
			writeError(w, invalid("limit", "limit harus 1 sampai 200."))
			return
		}
		limit = parsed
	}
	reviews, err := h.repo.ListReviews(r.Context(), storeID, limit)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"reviews": reviews})
}

func (h *handler) createReview(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	storeID, ok := pathUUID(w, r, "storeID")
	if !ok {
		return
	}
	var input ReviewInput
	if !decodeJSON(w, r, &input) {
		return
	}
	if err := input.Normalize(); err != nil {
		writeError(w, err)
		return
	}
	ownerID, err := h.repo.StoreOwner(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	if ownerID == user.ID {
		writeAPIError(w, http.StatusForbidden, "forbidden", "Pemilik toko tidak dapat mengulas tokonya sendiri.", "")
		return
	}
	review, err := h.repo.UpsertReview(r.Context(), storeID, user.ID, input)
	if err != nil {
		writeError(w, err)
		return
	}
	// Kembalikan toko terbaru agar rating_avg/rating_count langsung sinkron di UI.
	store, err := h.repo.GetStore(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"review": review, "store": store})
}

// Helpers -----------------------------------------------------------------------

func currentUser(w http.ResponseWriter, r *http.Request) (auth.User, bool) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok || user.ID == "" {
		writeAPIError(w, http.StatusUnauthorized, "unauthorized", "Identitas pengguna tidak tersedia.", "")
		return auth.User{}, false
	}
	return user, true
}

// pathUUID menolak id non-UUID (misalnya id toko contoh lokal) sebagai 404.
func pathUUID(w http.ResponseWriter, r *http.Request, name string) (string, bool) {
	value := r.PathValue(name)
	if !isUUID(value) {
		writeError(w, ErrNotFound)
		return "", false
	}
	return value, true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeAPIError(w, http.StatusRequestEntityTooLarge, "payload_too_large", "Data terlalu besar. Gunakan gambar yang lebih kecil.", "")
			return false
		}
		writeAPIError(w, http.StatusBadRequest, "invalid_json", "Body permintaan harus JSON yang valid.", "")
		return false
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeAPIError(w, http.StatusBadRequest, "invalid_json", "Body permintaan harus berisi satu objek JSON.", "")
		return false
	}
	return true
}

func writeError(w http.ResponseWriter, err error) {
	var validation *ValidationError
	switch {
	case errors.As(err, &validation):
		writeAPIError(w, http.StatusUnprocessableEntity, "validation_failed", validation.Message, validation.Field)
	case errors.Is(err, ErrNotFound):
		writeAPIError(w, http.StatusNotFound, "not_found", "Data tidak ditemukan.", "")
	case errors.Is(err, ErrStoreLimit):
		writeAPIError(w, http.StatusUnprocessableEntity, "store_limit", "Setiap pengguna hanya boleh memiliki 1 toko aktif. Ubah atau hapus toko yang ada dulu.", "")
	case errors.Is(err, ErrStoreHasOrders):
		writeAPIError(w, http.StatusConflict, "store_has_orders", "Toko ini sudah punya riwayat pesanan sehingga tidak bisa dihapus permanen. Nonaktifkan tokonya saja.", "")
	case errors.Is(err, ErrUnknownUser):
		writeAPIError(w, http.StatusForbidden, "profile_missing", "Profil pengguna belum tersinkron. Masuk ulang lalu coba lagi.", "")
	default:
		log.Printf("dashboard api error: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "internal_error", "Terjadi kesalahan pada server.", "")
	}
}

func writeAPIError(w http.ResponseWriter, status int, code, message, field string) {
	body := map[string]string{"code": code, "message": message}
	if field != "" {
		body["field"] = field
	}
	writeJSON(w, status, map[string]any{"error": body})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
