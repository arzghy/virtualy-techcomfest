package virty

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"time"
)

// STTKeyterms membantu ElevenLabs mengenali istilah domain Virtualy.
var STTKeyterms = []string{
	"Virty", "Virtualy", "kaos lengan pendek", "kaos lengan panjang", "celana panjang", "celana pendek",
	"rok panjang", "rok pendek", "kemeja lengan pendek", "kemeja lengan panjang", "jaket", "sepatu",
	"Mapbox", "diskon", "stok", "oversized", "sneakers",
}

// Transcriber mengubah rekaman suara menjadi teks.
type Transcriber interface {
	Transcribe(ctx context.Context, audio []byte, filename, contentType string) (string, error)
}

// ElevenLabs adalah klien Speech-to-Text ElevenLabs.
type ElevenLabs struct {
	APIKey   string
	Model    string
	Language string
	BaseURL  string
	Client   *http.Client
}

// ErrSTTUnavailable berarti layanan transkripsi gagal.
var ErrSTTUnavailable = errors.New("speech-to-text unavailable")

type sttAttempt struct {
	model    string
	keyterms bool
}

// Transcribe mencoba model yang dikonfigurasi dengan keyterms, lalu tanpa
// keyterms, lalu scribe_v2 bila permintaan ditolak sebagai tidak valid.
func (e *ElevenLabs) Transcribe(ctx context.Context, audio []byte, filename, contentType string) (string, error) {
	model := e.Model
	if model == "" {
		model = "scribe_v3"
	}
	attempts := []sttAttempt{{model, true}, {model, false}}
	if model != "scribe_v2" {
		attempts = append(attempts, sttAttempt{"scribe_v2", false})
	}
	var lastErr error
	for _, attempt := range attempts {
		text, status, err := e.request(ctx, audio, filename, contentType, attempt)
		if err == nil {
			return text, nil
		}
		lastErr = err
		if status != http.StatusBadRequest && status != http.StatusUnprocessableEntity {
			break
		}
	}
	return "", lastErr
}

func (e *ElevenLabs) request(ctx context.Context, audio []byte, filename, contentType string, attempt sttAttempt) (string, int, error) {
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	_ = form.WriteField("model_id", attempt.model)
	if e.Language != "" {
		_ = form.WriteField("language_code", e.Language)
	}
	_ = form.WriteField("tag_audio_events", "false")
	if attempt.keyterms {
		for _, term := range STTKeyterms {
			_ = form.WriteField("keyterms", term)
		}
	}
	header := make(textproto.MIMEHeader)
	header.Set("Content-Disposition", fmt.Sprintf(`form-data; name="file"; filename=%q`, filename))
	header.Set("Content-Type", contentType)
	part, err := form.CreatePart(header)
	if err != nil {
		return "", 0, err
	}
	if _, err := part.Write(audio); err != nil {
		return "", 0, err
	}
	if err := form.Close(); err != nil {
		return "", 0, err
	}

	base := strings.TrimRight(e.BaseURL, "/")
	if base == "" {
		base = "https://api.elevenlabs.io"
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/v1/speech-to-text", &body)
	if err != nil {
		return "", 0, err
	}
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set("xi-api-key", e.APIKey)
	client := e.Client
	if client == nil {
		client = &http.Client{Timeout: 60 * time.Second}
	}
	resp, err := client.Do(req)
	if err != nil {
		return "", 0, fmt.Errorf("%w: %v", ErrSTTUnavailable, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		snippet := string(raw)
		if len(snippet) > 300 {
			snippet = snippet[:300]
		}
		return "", resp.StatusCode, fmt.Errorf("%w: HTTP %d: %s", ErrSTTUnavailable, resp.StatusCode, snippet)
	}
	var out struct {
		Text string `json:"text"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return "", resp.StatusCode, fmt.Errorf("%w: decode: %v", ErrSTTUnavailable, err)
	}
	return strings.TrimSpace(out.Text), resp.StatusCode, nil
}
