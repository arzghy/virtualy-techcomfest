package virty

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/textproto"
	"strings"
	"time"
)

// Groq adalah klien Speech-to-Text Whisper lewat API Groq yang kompatibel
// dengan OpenAI. Free tier Groq cukup untuk demo; model bawaan
// whisper-large-v3-turbo menerima webm/ogg/mp4/wav langsung dari browser.
type Groq struct {
	APIKey   string
	Model    string
	Language string
	BaseURL  string
	Client   *http.Client
}

// Transcribe mengirim rekaman ke Groq. Istilah domain dikirim lewat parameter
// prompt (maksimal 224 token). Bila prompt ditolak sebagai tidak valid, coba
// lagi tanpa prompt.
func (g *Groq) Transcribe(ctx context.Context, audio []byte, filename, contentType string) (string, error) {
	model := g.Model
	if model == "" {
		model = "whisper-large-v3-turbo"
	}
	language := g.Language
	if language == "" {
		language = "id" // ISO-639-1 untuk bahasa Indonesia.
	}
	prompt := "Virty, asisten suara aplikasi fesyen Virtualy. Istilah: " + strings.Join(STTKeyterms, ", ") + "."
	text, status, err := g.request(ctx, audio, filename, contentType, model, language, prompt)
	if err == nil {
		return normalizeTranscript(text), nil
	}
	if status != http.StatusBadRequest && status != http.StatusUnprocessableEntity {
		return "", err
	}
	text, _, retryErr := g.request(ctx, audio, filename, contentType, model, language, "")
	if retryErr != nil {
		return "", err
	}
	return normalizeTranscript(text), nil
}

func (g *Groq) request(ctx context.Context, audio []byte, filename, contentType, model, language, prompt string) (string, int, error) {
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	_ = form.WriteField("model", model)
	_ = form.WriteField("language", language)
	_ = form.WriteField("response_format", "json")
	// Decoding deterministik mengurangi variasi salah dengar antar-rekaman.
	_ = form.WriteField("temperature", "0")
	if prompt != "" {
		_ = form.WriteField("prompt", prompt)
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

	base := strings.TrimRight(g.BaseURL, "/")
	if base == "" {
		base = "https://api.groq.com"
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/openai/v1/audio/transcriptions", &body)
	if err != nil {
		return "", 0, err
	}
	req.Header.Set("Content-Type", form.FormDataContentType())
	req.Header.Set("Authorization", "Bearer "+g.APIKey)
	client := g.Client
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