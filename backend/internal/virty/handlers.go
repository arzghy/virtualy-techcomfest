package virty

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"virtualy/backend/internal/auth"
)

const (
	maxChatBodyBytes  = 3 << 20 // lampiran motif bisa berupa URL Storage; data URL kecil masih muat
	maxAudioBytes     = 10 << 20
	minAudioBytes     = 1 << 10
	rateLimitRequests = 20
	rateLimitWindow   = time.Minute
)

// Options mengatur handler Virty. Agent atau STT yang nil berarti fitur itu
// tidak aktif dan endpoint-nya menjawab 503.
type Options struct {
	Agent *Agent
	STT   Transcriber
	Now   func() time.Time
}

type handler struct {
	opts    Options
	limiter *rateLimiter
}

// Register memasang endpoint Virty.
func Register(mux *http.ServeMux, opts Options, requireAuth func(http.Handler) http.Handler) {
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	h := &handler{opts: opts, limiter: &rateLimiter{now: now, hits: map[string][]time.Time{}}}
	mux.Handle("GET /api/v1/virty/status", http.HandlerFunc(h.status))
	mux.Handle("POST /api/v1/virty/chat", requireAuth(http.HandlerFunc(h.chat)))
	mux.Handle("POST /api/v1/virty/stt", requireAuth(http.HandlerFunc(h.stt)))
}

func (h *handler) status(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]bool{"chat": h.opts.Agent != nil, "stt": h.opts.STT != nil})
}

func (h *handler) user(w http.ResponseWriter, r *http.Request) (auth.User, bool) {
	user, ok := auth.UserFromContext(r.Context())
	if !ok {
		writeAPIError(w, http.StatusUnauthorized, "unauthorized", "Masuk dulu untuk mengobrol dengan Virty.")
		return auth.User{}, false
	}
	if !h.limiter.allow(user.ID) {
		writeAPIError(w, http.StatusTooManyRequests, "rate_limited", "Virty sedang kewalahan. Tunggu sebentar lalu coba lagi.")
		return auth.User{}, false
	}
	return user, true
}

func (h *handler) chat(w http.ResponseWriter, r *http.Request) {
	if h.opts.Agent == nil {
		writeAPIError(w, http.StatusServiceUnavailable, "virty_disabled", "Virty belum diaktifkan di server (AI_API_KEY kosong).")
		return
	}
	user, ok := h.user(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxChatBodyBytes)
	var req ChatRequest
	decoder := json.NewDecoder(r.Body)
	if err := decoder.Decode(&req); err != nil {
		writeAPIError(w, http.StatusBadRequest, "invalid_json", "Format pesan tidak valid.")
		return
	}
	response, err := h.opts.Agent.Run(r.Context(), user.ID, req)
	var bad *ErrBadRequest
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, response)
	case errors.As(err, &bad):
		writeAPIError(w, http.StatusUnprocessableEntity, "invalid_request", bad.Message)
	case errors.Is(err, ErrModelUnavailable):
		log.Printf("virty model: %v", err)
		writeAPIError(w, http.StatusBadGateway, "model_unavailable", "Virty sedang tidak bisa berpikir. Coba lagi sebentar lagi.")
	default:
		log.Printf("virty chat: %v", err)
		writeAPIError(w, http.StatusInternalServerError, "internal", "Terjadi kesalahan di server.")
	}
}

var allowedAudioTypes = map[string]string{
	"audio/webm":  "rekaman.webm",
	"audio/ogg":   "rekaman.ogg",
	"audio/mp4":   "rekaman.m4a",
	"audio/mpeg":  "rekaman.mp3",
	"audio/wav":   "rekaman.wav",
	"audio/x-m4a": "rekaman.m4a",
}

func (h *handler) stt(w http.ResponseWriter, r *http.Request) {
	if h.opts.STT == nil {
		writeAPIError(w, http.StatusServiceUnavailable, "stt_disabled", "Mikrofon Virty belum diaktifkan di server (ELEVENLABS_API_KEY kosong).")
		return
	}
	if _, ok := h.user(w, r); !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxAudioBytes+(64<<10))
	if err := r.ParseMultipartForm(1 << 20); err != nil {
		writeAPIError(w, http.StatusRequestEntityTooLarge, "audio_too_large", "Rekaman terlalu besar (maksimal 10 MB).")
		return
	}
	file, header, err := r.FormFile("audio")
	if err != nil {
		writeAPIError(w, http.StatusBadRequest, "missing_audio", "Rekaman suara tidak ditemukan.")
		return
	}
	defer file.Close()
	contentType := strings.ToLower(strings.TrimSpace(strings.SplitN(header.Header.Get("Content-Type"), ";", 2)[0]))
	filename, ok := allowedAudioTypes[contentType]
	if !ok {
		writeAPIError(w, http.StatusUnsupportedMediaType, "unsupported_audio", "Format rekaman tidak didukung.")
		return
	}
	audio, err := io.ReadAll(io.LimitReader(file, maxAudioBytes+1))
	if err != nil || len(audio) > maxAudioBytes {
		writeAPIError(w, http.StatusRequestEntityTooLarge, "audio_too_large", "Rekaman terlalu besar (maksimal 10 MB).")
		return
	}
	if len(audio) < minAudioBytes {
		writeAPIError(w, http.StatusUnprocessableEntity, "audio_too_short", "Rekaman terlalu singkat. Tahan sedikit lebih lama saat bicara.")
		return
	}
	text, err := h.opts.STT.Transcribe(r.Context(), audio, filename, contentType)
	if err != nil {
		log.Printf("virty stt: %v", err)
		writeAPIError(w, http.StatusBadGateway, "stt_unavailable", "Suara belum bisa diubah menjadi teks. Coba lagi atau ketik pesanmu.")
		return
	}
	if text == "" {
		writeAPIError(w, http.StatusUnprocessableEntity, "no_speech", "Virty tidak mendengar suara apa pun. Coba bicara lebih dekat ke mikrofon.")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"text": text})
}

// rateLimiter membatasi permintaan per pengguna dalam jendela geser satu menit.
type rateLimiter struct {
	mu   sync.Mutex
	now  func() time.Time
	hits map[string][]time.Time
}

func (l *rateLimiter) allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	cutoff := now.Add(-rateLimitWindow)
	recent := l.hits[key][:0]
	for _, hit := range l.hits[key] {
		if hit.After(cutoff) {
			recent = append(recent, hit)
		}
	}
	if len(recent) >= rateLimitRequests {
		l.hits[key] = recent
		return false
	}
	l.hits[key] = append(recent, now)
	// Bersihkan kunci lama sesekali agar peta tidak tumbuh tanpa batas.
	if len(l.hits) > 10_000 {
		for user, times := range l.hits {
			if len(times) == 0 || !times[len(times)-1].After(cutoff) {
				delete(l.hits, user)
			}
		}
	}
	return true
}

func writeAPIError(w http.ResponseWriter, status int, code, message string) {
	writeJSON(w, status, map[string]any{"error": map[string]string{"code": code, "message": message}})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
