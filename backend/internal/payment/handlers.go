package payment

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"time"

	"virtualy/backend/internal/auth"
)

const (
	maxCheckoutBody = 64 << 10
	maxWebhookBody  = 64 << 10
)

// Gateway adalah bagian Midtrans yang dipakai handler; test memakai versi tiruan.
type Gateway interface {
	CreateSnap(ctx context.Context, req SnapRequest) (token, redirectURL string, err error)
	Status(ctx context.Context, orderCode string) (Notification, error)
	ValidSignature(n Notification) bool
}

// Options mengatur URL kembali setelah halaman Snap ditutup.
type Options struct {
	FrontendURL string
	Now         func() time.Time
}

type handler struct {
	repo    Repository
	gateway Gateway
	signer  Signer
	opts    Options
}

// Register memasang route checkout, status, webhook, dan voucher.
func Register(mux *http.ServeMux, repo Repository, gateway Gateway, signer Signer,
	requireAuth func(http.Handler) http.Handler, opts Options) {
	if opts.Now == nil {
		opts.Now = time.Now
	}
	h := &handler{repo: repo, gateway: gateway, signer: signer, opts: opts}
	protect := func(fn http.HandlerFunc) http.Handler { return requireAuth(fn) }

	mux.Handle("POST /api/v1/orders/checkout", protect(h.checkout))
	mux.Handle("GET /api/v1/orders", protect(h.listMine))
	mux.Handle("GET /api/v1/orders/{code}", protect(h.getOrder))
	mux.Handle("POST /api/v1/orders/{code}/sync-status", protect(h.syncStatus))
	mux.HandleFunc("POST /api/v1/payments/midtrans-webhook", h.webhook)

	mux.Handle("GET /api/v1/stores/{storeID}/orders", protect(h.storeOrders))
	mux.Handle("POST /api/v1/vouchers/verify", protect(h.verifyVoucher))
	mux.Handle("POST /api/v1/vouchers/redeem", protect(h.redeemVoucher))
}

// Views ----------------------------------------------------------------------------

func (h *handler) buyerView(order Order) Order {
	if order.Voucher != nil {
		voucher := *order.Voucher
		voucher.Status = EffectiveVoucherStatus(voucher, h.opts.Now())
		voucher.QR = QRPayload(voucher.Code, voucher.Signature)
		order.Voucher = &voucher
	}
	if order.Status != StatusPending {
		order.SnapToken, order.SnapRedirectURL = nil, nil
	}
	return order
}

// ownerView tidak memuat token Snap maupun isi QR milik pembeli.
func (h *handler) ownerView(order Order) Order {
	order.SnapToken, order.SnapRedirectURL = nil, nil
	if order.Voucher != nil {
		voucher := *order.Voucher
		voucher.Status = EffectiveVoucherStatus(voucher, h.opts.Now())
		voucher.QR = ""
		order.Voucher = &voucher
	}
	return order
}

// Pembeli --------------------------------------------------------------------------

func (h *handler) checkout(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	var input CheckoutInput
	if !decodeJSON(w, r, &input, maxCheckoutBody) {
		return
	}
	input.StoreID = strings.ToLower(strings.TrimSpace(input.StoreID))
	if !isUUID(input.StoreID) {
		writeError(w, invalid("store_id", "Pembayaran hanya untuk toko yang terdaftar di peta."))
		return
	}
	items, err := NormalizeItems(input.Items)
	if err != nil {
		writeError(w, err)
		return
	}
	contact, err := NormalizeContact(input.Contact)
	if err != nil {
		writeError(w, err)
		return
	}

	ctx := r.Context()
	ownerID, err := h.repo.StoreOwner(ctx, input.StoreID)
	if err != nil {
		writeError(w, err)
		return
	}
	if ownerID == user.ID {
		writeError(w, invalid("store_id", "Pemilik toko tidak dapat membeli dari tokonya sendiri."))
		return
	}

	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ProductID)
	}
	catalog, err := h.repo.CheckoutProducts(ctx, input.StoreID, ids)
	if err != nil {
		writeError(w, err)
		return
	}
	lines, totals, err := PriceOrder(items, catalog, input.StoreID)
	if err != nil {
		writeError(w, err)
		return
	}

	now := h.opts.Now()
	order, err := h.repo.CreateOrder(ctx, NewOrder{
		Code:      NewOrderCode(now),
		UserID:    user.ID,
		StoreID:   input.StoreID,
		Lines:     lines,
		Totals:    totals,
		ExpiresAt: now.Add(PendingValidity),
		Contact:   contact,
	})
	if err != nil {
		writeError(w, err)
		return
	}

	finishURL := ""
	if h.opts.FrontendURL != "" {
		finishURL = h.opts.FrontendURL + "/pesanan/" + order.Code
	}
	token, redirectURL, err := h.gateway.CreateSnap(ctx, SnapRequest{
		OrderCode: order.Code, Total: order.Total, Lines: lines, CustomerEmail: user.Email, FinishURL: finishURL,
		CustomerName: contact.RecipientName, CustomerPhone: contact.Phone,
	})
	if err != nil {
		log.Printf("payment: create snap %s: %v", order.Code, err)
		if _, markErr := h.repo.ApplyStatus(ctx, order.Code, StatusUpdate{Status: StatusFailed}, h.signer.Issuer()); markErr != nil {
			log.Printf("payment: mark %s failed: %v", order.Code, markErr)
		}
		writeAPIError(w, http.StatusBadGateway, "payment_unavailable",
			"Midtrans belum dapat dihubungi. Keranjang Anda aman, coba bayar lagi sebentar lagi.", "")
		return
	}
	if err := h.repo.SetSnap(ctx, order.Code, token, redirectURL); err != nil {
		writeError(w, err)
		return
	}
	order.SnapToken, order.SnapRedirectURL = &token, &redirectURL
	writeJSON(w, http.StatusCreated, map[string]any{"order": h.buyerView(order)})
}

func (h *handler) listMine(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	orders, err := h.repo.ListBuyerOrders(r.Context(), user.ID)
	if err != nil {
		writeError(w, err)
		return
	}
	for i := range orders {
		orders[i] = h.buyerView(orders[i])
	}
	writeJSON(w, http.StatusOK, map[string]any{"orders": orders})
}

func (h *handler) getOrder(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	order, err := h.repo.OrderByCode(r.Context(), r.PathValue("code"))
	if err != nil {
		writeError(w, err)
		return
	}
	switch user.ID {
	case order.UserID:
		writeJSON(w, http.StatusOK, map[string]any{"order": h.buyerView(order)})
	case order.Store.OwnerID:
		writeJSON(w, http.StatusOK, map[string]any{"order": h.ownerView(order)})
	default:
		// 404, bukan 403, agar kode pesanan orang lain tidak bisa ditebak keberadaannya.
		writeError(w, ErrNotFound)
	}
}

// syncStatus menanyakan status langsung ke Midtrans: jalur cadangan saat webhook
// belum terpasang (pengujian lokal) atau terlambat datang.
func (h *handler) syncStatus(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	order, err := h.repo.OrderByCode(ctx, r.PathValue("code"))
	if err != nil {
		writeError(w, err)
		return
	}
	if order.UserID != user.ID {
		writeError(w, ErrNotFound)
		return
	}
	if order.Status != StatusPending {
		writeJSON(w, http.StatusOK, map[string]any{"order": h.buyerView(order)})
		return
	}

	notification, err := h.gateway.Status(ctx, order.Code)
	if err != nil {
		log.Printf("payment: status %s: %v", order.Code, err)
		writeAPIError(w, http.StatusBadGateway, "payment_unavailable", "Status pembayaran belum dapat dicek. Coba lagi sebentar lagi.", "")
		return
	}
	// Midtrans menjawab status_code 404 bila pembeli belum memilih metode bayar.
	if notification.TransactionStatus == "" || notification.StatusCode == "404" {
		writeJSON(w, http.StatusOK, map[string]any{"order": h.buyerView(order)})
		return
	}
	update, err := notification.Update()
	if err != nil {
		log.Printf("payment: status %s: %v", order.Code, err)
		writeJSON(w, http.StatusOK, map[string]any{"order": h.buyerView(order)})
		return
	}
	updated, err := h.repo.ApplyStatus(ctx, order.Code, update, h.signer.Issuer())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"order": h.buyerView(updated)})
}

// webhook adalah jalur utama perubahan status. Respons non-2xx membuat Midtrans
// mengirim ulang, jadi hanya kegagalan server yang dibalas 500.
func (h *handler) webhook(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxWebhookBody)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		writeAPIError(w, http.StatusBadRequest, "invalid_body", "Body notifikasi tidak terbaca.", "")
		return
	}
	var notification Notification
	if err := json.Unmarshal(raw, &notification); err != nil || notification.OrderID == "" {
		writeAPIError(w, http.StatusBadRequest, "invalid_json", "Notifikasi bukan JSON Midtrans.", "")
		return
	}
	ctx := r.Context()
	logResult := func(valid bool, processing, message string) {
		if err := h.repo.LogWebhook(ctx, notification.OrderID, raw, valid, processing, message); err != nil {
			log.Printf("payment: %v", err)
		}
	}

	if !h.gateway.ValidSignature(notification) {
		logResult(false, "failed", "signature tidak valid")
		writeAPIError(w, http.StatusForbidden, "invalid_signature", "Signature Midtrans tidak valid.", "")
		return
	}
	update, err := notification.Update()
	if err != nil {
		logResult(true, "ignored", err.Error())
		writeJSON(w, http.StatusOK, map[string]string{"status": "ignored"})
		return
	}
	if _, err := h.repo.ApplyStatus(ctx, notification.OrderID, update, h.signer.Issuer()); err != nil {
		if errors.Is(err, ErrNotFound) {
			logResult(true, "ignored", "pesanan tidak ditemukan")
			writeJSON(w, http.StatusOK, map[string]string{"status": "ignored"})
			return
		}
		log.Printf("payment: webhook %s: %v", notification.OrderID, err)
		logResult(true, "failed", err.Error())
		writeAPIError(w, http.StatusInternalServerError, "internal_error", "Notifikasi gagal diproses.", "")
		return
	}
	logResult(true, "processed", "")
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

// Pemilik toko ---------------------------------------------------------------------

func (h *handler) storeOrders(w http.ResponseWriter, r *http.Request) {
	user, ok := currentUser(w, r)
	if !ok {
		return
	}
	storeID := strings.ToLower(r.PathValue("storeID"))
	if !isUUID(storeID) {
		writeError(w, ErrNotFound)
		return
	}
	ownerID, err := h.repo.StoreOwner(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	if ownerID != user.ID {
		writeError(w, ErrForbidden)
		return
	}
	orders, err := h.repo.ListStoreOrders(r.Context(), storeID)
	if err != nil {
		writeError(w, err)
		return
	}
	for i := range orders {
		orders[i] = h.ownerView(orders[i])
	}
	writeJSON(w, http.StatusOK, map[string]any{"orders": orders})
}

type voucherRequest struct {
	Code string `json:"code"`
}

// voucherForOwner mengurai input, memeriksa tanda tangan QR, dan memastikan
// voucher memang untuk toko milik pengguna yang login.
func (h *handler) voucherForOwner(w http.ResponseWriter, r *http.Request) (auth.User, string, Order, bool) {
	user, ok := currentUser(w, r)
	if !ok {
		return auth.User{}, "", Order{}, false
	}
	var body voucherRequest
	if !decodeJSON(w, r, &body, 4<<10) {
		return auth.User{}, "", Order{}, false
	}
	code, signature, err := ParseVoucherInput(body.Code)
	if err != nil {
		writeError(w, err)
		return auth.User{}, "", Order{}, false
	}
	order, err := h.repo.VoucherOrder(r.Context(), code)
	if err != nil {
		writeError(w, err)
		return auth.User{}, "", Order{}, false
	}
	if signature != "" && !h.signer.Verify(code, order.Code, order.Store.ID, signature) {
		writeError(w, ErrBadSignature)
		return auth.User{}, "", Order{}, false
	}
	if order.Store.OwnerID != user.ID {
		writeError(w, ErrForbidden)
		return auth.User{}, "", Order{}, false
	}
	return user, code, order, true
}

func (h *handler) verifyVoucher(w http.ResponseWriter, r *http.Request) {
	_, _, order, ok := h.voucherForOwner(w, r)
	if !ok {
		return
	}
	view := h.ownerView(order)
	canRedeem := order.Status == StatusPaid && view.Voucher != nil && view.Voucher.Status == VoucherActive
	writeJSON(w, http.StatusOK, map[string]any{"order": view, "can_redeem": canRedeem})
}

func (h *handler) redeemVoucher(w http.ResponseWriter, r *http.Request) {
	user, code, _, ok := h.voucherForOwner(w, r)
	if !ok {
		return
	}
	order, err := h.repo.RedeemVoucher(r.Context(), code, user.ID, h.opts.Now())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"order": h.ownerView(order)})
}

// Helpers --------------------------------------------------------------------------

func currentUser(w http.ResponseWriter, r *http.Request) (auth.User, bool) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok || user.ID == "" {
		writeAPIError(w, http.StatusUnauthorized, "unauthorized", "Identitas pengguna tidak tersedia.", "")
		return auth.User{}, false
	}
	return user, true
}

func decodeJSON(w http.ResponseWriter, r *http.Request, dst any, limit int64) bool {
	r.Body = http.MaxBytesReader(w, r.Body, limit)
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(dst); err != nil {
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
	case errors.Is(err, ErrForbidden):
		writeAPIError(w, http.StatusForbidden, "forbidden", "Voucher ini bukan untuk toko Anda.", "")
	case errors.Is(err, ErrUnknownUser):
		writeAPIError(w, http.StatusForbidden, "profile_missing", "Profil pengguna belum tersinkron. Masuk ulang lalu coba lagi.", "")
	case errors.Is(err, ErrBadSignature):
		writeAPIError(w, http.StatusUnprocessableEntity, "invalid_signature", "QR voucher tidak sah atau sudah diubah.", "code")
	case errors.Is(err, ErrVoucherUsed):
		writeAPIError(w, http.StatusConflict, "voucher_redeemed", "Voucher ini sudah ditukarkan.", "")
	case errors.Is(err, ErrVoucherExpired):
		writeAPIError(w, http.StatusConflict, "voucher_expired", "Masa berlaku voucher sudah habis.", "")
	case errors.Is(err, ErrVoucherInactive):
		writeAPIError(w, http.StatusConflict, "voucher_inactive", "Pesanan ini belum lunas atau voucher tidak aktif.", "")
	default:
		log.Printf("payment api error: %v", err)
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
