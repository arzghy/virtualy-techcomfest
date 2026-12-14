package dashboard

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	maxSourcePhotoBytes = 8 << 20
	videoRequestTimeout = 5 * time.Minute
)

// RegisterVideo memasang route video produk. gen nil = fitur mati (503).
// protectGenerate sebaiknya membatasi laju lebih ketat karena tiap panggilan
// ke model video berbayar.
func RegisterVideo(mux *http.ServeMux, repo Repository, protect, protectGenerate func(http.Handler) http.Handler, gen VideoGenerator) {
	newVideoHandler(repo, gen).register(mux, protect, protectGenerate)
}

func newVideoHandler(repo Repository, gen VideoGenerator) *videoHandler {
	return &videoHandler{
		handler: handler{repo: repo},
		gen:     gen,
		photos: &http.Client{
			Timeout: 20 * time.Second,
			// Foto hanya boleh diambil dari host storage yang diizinkan; redirect
			// ke host lain ditolak agar endpoint ini tidak bisa dipakai untuk SSRF.
			CheckRedirect: func(req *http.Request, _ []*http.Request) error {
				if req.URL.Scheme != "https" || !imageHostAllowed(req.URL.Hostname()) {
					return errors.New("redirect ke host tidak diizinkan")
				}
				return nil
			},
		},
	}
}

func (h *videoHandler) register(mux *http.ServeMux, protect, protectGenerate func(http.Handler) http.Handler) {
	mux.Handle("POST /api/v1/stores/{storeID}/products/{productID}/video/generate",
		protectGenerate(http.HandlerFunc(h.generateProductVideo)))
	mux.Handle("PUT /api/v1/stores/{storeID}/products/{productID}/video",
		protect(http.HandlerFunc(h.setProductVideo)))
}

type videoHandler struct {
	handler
	gen    VideoGenerator
	photos *http.Client
}

// generateProductVideo membuat klip dari foto produk dan mengirim MP4 ke
// browser pemilik toko. Browser yang mengunggahnya ke Supabase Storage (bucket
// product-videos) lalu menyimpan URL-nya lewat PUT .../video.
func (h *videoHandler) generateProductVideo(w http.ResponseWriter, r *http.Request) {
	if h.gen == nil {
		writeAPIError(w, http.StatusServiceUnavailable, "video_disabled",
			"Video AI belum aktif: GEMINI_API_KEY belum diisi di backend.", "")
		return
	}
	storeID, ok := h.requireOwner(w, r)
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
	if product.ImageURL == nil || *product.ImageURL == "" {
		writeAPIError(w, http.StatusUnprocessableEntity, "photo_required",
			"Unggah foto produk dulu, video dibuat dari foto itu.", "imageUrl")
		return
	}

	// Server memakai Read/WriteTimeout 15 detik; pembuatan video butuh 1-3 menit.
	// Tanpa memperpanjang read deadline, pembacaan latar net/http akan habis
	// waktu dan membatalkan context permintaan ini.
	rc := http.NewResponseController(w)
	deadline := time.Now().Add(videoRequestTimeout + 30*time.Second)
	_ = rc.SetReadDeadline(deadline)
	_ = rc.SetWriteDeadline(deadline)

	ctx, cancel := context.WithTimeout(r.Context(), videoRequestTimeout)
	defer cancel()

	photo, mimeType, err := h.fetchPhoto(ctx, *product.ImageURL)
	if err != nil {
		log.Printf("video produk %s: ambil foto gagal: %v", productID, err)
		writeAPIError(w, http.StatusUnprocessableEntity, "photo_unreadable",
			"Foto produk tidak bisa dibaca. Unggah ulang foto JPG, PNG, atau WebP.", "imageUrl")
		return
	}

	video, err := h.gen.Generate(ctx, photo, mimeType, productVideoPrompt(product))
	if err != nil {
		var genErr *VideoGenerationError
		if errors.As(err, &genErr) {
			writeAPIError(w, genErr.Status, genErr.Code, genErr.Message, "")
			return
		}
		log.Printf("video produk %s: %v", productID, err)
		writeAPIError(w, http.StatusBadGateway, "video_failed", "Layanan video AI sedang bermasalah. Coba lagi nanti.", "")
		return
	}

	w.Header().Set("Content-Type", "video/mp4")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Length", fmt.Sprint(len(video)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(video)
}

func (h *videoHandler) fetchPhoto(ctx context.Context, raw string) ([]byte, string, error) {
	parsed, err := url.Parse(raw)
	if err != nil || parsed.Scheme != "https" || !imageHostAllowed(parsed.Hostname()) {
		return nil, "", errors.New("url foto di luar storage yang diizinkan")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, parsed.String(), nil)
	if err != nil {
		return nil, "", err
	}
	resp, err := h.photos.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("status %d", resp.StatusCode)
	}
	mimeType := strings.ToLower(strings.TrimSpace(strings.Split(resp.Header.Get("Content-Type"), ";")[0]))
	switch mimeType {
	case "image/jpeg", "image/png", "image/webp":
	default:
		return nil, "", fmt.Errorf("tipe foto %q tidak didukung", mimeType)
	}
	photo, err := io.ReadAll(io.LimitReader(resp.Body, maxSourcePhotoBytes+1))
	if err != nil {
		return nil, "", err
	}
	if len(photo) == 0 || len(photo) > maxSourcePhotoBytes {
		return nil, "", errors.New("ukuran foto di luar batas")
	}
	return photo, mimeType, nil
}

// productVideoPrompt ditulis dalam bahasa Inggris karena Omni paling andal di
// bahasa itu. Prompt menjaga busana tetap sama persis dengan foto.
func productVideoPrompt(product Product) string {
	kind := strings.ReplaceAll(product.Category, "_", " ")
	return fmt.Sprintf(
		"Short realistic product video of exactly this garment (%s, a %s) from the photo. "+
			"Keep its colors, pattern, fabric texture, print and shape identical to the photo. "+
			"Slow smooth camera orbit around the garment with soft studio lighting; "+
			"the fabric sways gently as if in a light breeze. Clean neutral background. "+
			"Do not show any people or faces, do not add text, logos or watermarks, no music.",
		strings.ReplaceAll(product.Name, "\"", ""), kind,
	)
}

type productVideoInput struct {
	VideoURL *string `json:"videoUrl"`
}

// setProductVideo menyimpan (atau menghapus bila null/kosong) URL video produk.
func (h *videoHandler) setProductVideo(w http.ResponseWriter, r *http.Request) {
	storeID, ok := h.requireOwner(w, r)
	if !ok {
		return
	}
	productID, ok := pathUUID(w, r, "productID")
	if !ok {
		return
	}
	var input productVideoInput
	if !decodeJSON(w, r, &input) {
		return
	}
	var videoURL *string
	if input.VideoURL != nil {
		if trimmed := strings.TrimSpace(*input.VideoURL); trimmed != "" {
			if err := validateVideoURL(trimmed); err != nil {
				writeError(w, err)
				return
			}
			videoURL = &trimmed
		}
	}
	product, err := h.repo.SetProductVideo(r.Context(), storeID, productID, videoURL)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"product": product})
}

func validateVideoURL(value string) error {
	if len(value) > 2048 {
		return invalid("videoUrl", "URL video terlalu panjang.")
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.Hostname() == "" {
		return invalid("videoUrl", "URL video harus https yang valid.")
	}
	if !imageHostAllowed(parsed.Hostname()) {
		return invalid("videoUrl", "Video harus diunggah ke penyimpanan Virtualy, bukan URL eksternal.")
	}
	if !strings.HasSuffix(strings.ToLower(parsed.Path), ".mp4") {
		return invalid("videoUrl", "Video harus berformat MP4.")
	}
	return nil
}
