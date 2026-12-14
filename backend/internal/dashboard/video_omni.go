package dashboard

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

// Veo di Gemini API sudah dimatikan (Veo 2.0: 30 Juni 2026, Veo 3.1 Preview:
// 22 Oktober 2026). Penggantinya Gemini Omni Flash lewat Interactions API:
// satu POST berisi foto + prompt, jawaban memuat video MP4 (base64 atau URI).
const (
	defaultVideoModel   = "gemini-omni-1.2-flash"
	defaultGeminiBase   = "https://generativelanguage.googleapis.com/v1beta"
	videoDuration       = "6s"
	videoAspectRatio    = "9:16"
	videoResolution     = "720p"
	maxVideoBytes       = 20 << 20 // sama dengan batas bucket product-videos
	maxOmniResponseSize = 40 << 20 // base64 ~1,33x dari ukuran video
)

// VideoGenerator membuat klip MP4 dari satu foto produk.
type VideoGenerator interface {
	Generate(ctx context.Context, image []byte, mimeType, prompt string) ([]byte, error)
}

// VideoGenerationError membawa pesan yang aman ditampilkan ke pengguna.
type VideoGenerationError struct {
	Status  int
	Code    string
	Message string
}

func (e *VideoGenerationError) Error() string { return e.Code + ": " + e.Message }

// Omni memanggil Gemini Omni Flash. API key hanya hidup di backend.
type Omni struct {
	apiKey  string
	model   string
	baseURL string
	client  *http.Client
}

// NewOmniFromEnv membaca GEMINI_API_KEY (wajib) dan VIDEO_MODEL (opsional).
// Nil berarti fitur video AI mati.
func NewOmniFromEnv() *Omni {
	key := strings.TrimSpace(os.Getenv("GEMINI_API_KEY"))
	if key == "" {
		return nil
	}
	model := strings.TrimSpace(os.Getenv("VIDEO_MODEL"))
	if model == "" {
		model = defaultVideoModel
	}
	return &Omni{
		apiKey:  key,
		model:   model,
		baseURL: defaultGeminiBase,
		client:  &http.Client{Timeout: 5 * time.Minute},
	}
}

// Model mengembalikan ID model yang dipakai (untuk log).
func (o *Omni) Model() string { return o.model }

type omniPart struct {
	Type     string `json:"type"`
	Text     string `json:"text,omitempty"`
	Data     string `json:"data,omitempty"`
	MimeType string `json:"mime_type,omitempty"`
	URI      string `json:"uri,omitempty"`
}

type omniResponse struct {
	Status string `json:"status"`
	Steps  []struct {
		Type    string     `json:"type"`
		Content []omniPart `json:"content"`
	} `json:"steps"`
	Error *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
		Status  string `json:"status"`
	} `json:"error"`
}

// Generate mengirim foto + prompt dan mengembalikan byte MP4.
func (o *Omni) Generate(ctx context.Context, image []byte, mimeType, prompt string) ([]byte, error) {
	body, err := json.Marshal(map[string]any{
		"model": o.model,
		"input": []omniPart{
			{Type: "image", Data: base64.StdEncoding.EncodeToString(image), MimeType: mimeType},
			{Type: "text", Text: prompt},
		},
		"response_format": map[string]string{
			"type":         "video",
			"duration":     videoDuration,
			"aspect_ratio": videoAspectRatio,
			"resolution":   videoResolution,
		},
		"store": false,
	})
	if err != nil {
		return nil, fmt.Errorf("encode omni request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, o.baseURL+"/interactions", bytes.NewReader(body))
	if err != nil {
		return nil, fmt.Errorf("build omni request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-goog-api-key", o.apiKey)

	resp, err := o.client.Do(req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return nil, &VideoGenerationError{http.StatusGatewayTimeout, "video_timeout", "Pembuatan video terlalu lama. Coba lagi beberapa saat lagi."}
		}
		return nil, fmt.Errorf("call omni: %w", err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxOmniResponseSize+1))
	if err != nil {
		return nil, fmt.Errorf("read omni response: %w", err)
	}
	if len(raw) > maxOmniResponseSize {
		return nil, &VideoGenerationError{http.StatusBadGateway, "video_too_large", "Video hasil AI melebihi batas ukuran."}
	}

	var parsed omniResponse
	_ = json.Unmarshal(raw, &parsed)
	if resp.StatusCode != http.StatusOK {
		return nil, omniHTTPError(resp.StatusCode, parsed)
	}
	if parsed.Error != nil && parsed.Error.Message != "" {
		return nil, omniHTTPError(http.StatusBadRequest, parsed)
	}

	for _, step := range parsed.Steps {
		if step.Type != "model_output" {
			continue
		}
		for _, part := range step.Content {
			if part.Type != "video" {
				continue
			}
			if part.Data != "" {
				video, err := base64.StdEncoding.DecodeString(part.Data)
				if err != nil {
					return nil, fmt.Errorf("decode omni video: %w", err)
				}
				return checkVideoSize(video)
			}
			if part.URI != "" {
				return o.download(ctx, part.URI)
			}
		}
	}
	return nil, &VideoGenerationError{http.StatusBadGateway, "video_empty", "AI tidak mengembalikan video. Coba foto lain atau ulangi."}
}

// download mengambil video yang dikirim sebagai URI file Gemini.
func (o *Omni) download(ctx context.Context, uri string) ([]byte, error) {
	if !strings.HasPrefix(uri, "https://generativelanguage.googleapis.com/") {
		return nil, fmt.Errorf("unexpected omni video uri host")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, uri, nil)
	if err != nil {
		return nil, fmt.Errorf("build omni download: %w", err)
	}
	req.Header.Set("x-goog-api-key", o.apiKey)
	resp, err := o.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("download omni video: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download omni video: status %d", resp.StatusCode)
	}
	video, err := io.ReadAll(io.LimitReader(resp.Body, maxVideoBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read omni video: %w", err)
	}
	return checkVideoSize(video)
}

func checkVideoSize(video []byte) ([]byte, error) {
	if len(video) == 0 {
		return nil, &VideoGenerationError{http.StatusBadGateway, "video_empty", "AI tidak mengembalikan video. Coba foto lain atau ulangi."}
	}
	if len(video) > maxVideoBytes {
		return nil, &VideoGenerationError{http.StatusBadGateway, "video_too_large", "Video hasil AI melebihi batas 20 MB."}
	}
	return video, nil
}

// omniHTTPError menerjemahkan galat Gemini menjadi pesan untuk pemilik toko.
// Isi pesan asli tidak diteruskan apa adanya karena bisa memuat detail internal.
func omniHTTPError(status int, parsed omniResponse) error {
	message := ""
	if parsed.Error != nil {
		message = strings.ToLower(parsed.Error.Message)
	}
	switch {
	case status == http.StatusTooManyRequests:
		return &VideoGenerationError{http.StatusTooManyRequests, "video_quota", "Kuota video AI sedang habis. Coba lagi nanti."}
	case status == http.StatusUnauthorized || status == http.StatusForbidden:
		return &VideoGenerationError{http.StatusServiceUnavailable, "video_auth", "Kunci Gemini di server ditolak. Periksa GEMINI_API_KEY dan billing-nya."}
	case status == http.StatusNotFound:
		return &VideoGenerationError{http.StatusServiceUnavailable, "video_model", "Model video AI tidak tersedia untuk kunci ini."}
	case strings.Contains(message, "safety") || strings.Contains(message, "policy") ||
		strings.Contains(message, "person") || strings.Contains(message, "people") || strings.Contains(message, "blocked"):
		return &VideoGenerationError{http.StatusUnprocessableEntity, "video_rejected", "Foto ditolak filter keamanan AI. Pakai foto produk tanpa wajah orang."}
	case status >= 400 && status < 500:
		return &VideoGenerationError{http.StatusUnprocessableEntity, "video_rejected", "AI menolak foto ini. Coba foto produk lain yang lebih jelas."}
	default:
		return &VideoGenerationError{http.StatusBadGateway, "video_failed", "Layanan video AI sedang bermasalah. Coba lagi nanti."}
	}
}
