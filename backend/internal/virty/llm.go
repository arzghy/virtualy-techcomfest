package virty

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// ModelConfig dibaca dari AI_PROVIDER, AI_API_KEY, AI_MODEL, dan AI_BASE_URL.
type ModelConfig struct {
	Provider string
	APIKey   string
	Model    string
	BaseURL  string
	Client   *http.Client
}

// NewModel membuat klien LLM sesuai penyedia. Kunci kosong berarti Virty chat
// tidak aktif dan handler menjawab 503.
func NewModel(cfg ModelConfig) (Model, error) {
	if strings.TrimSpace(cfg.APIKey) == "" {
		return nil, nil
	}
	client := cfg.Client
	if client == nil {
		client = &http.Client{Timeout: 60 * time.Second}
	}
	switch strings.ToLower(strings.TrimSpace(cfg.Provider)) {
	case "", "gemini":
		model := cfg.Model
		if model == "" {
			model = "gemini-2.5-flash"
		}
		base := cfg.BaseURL
		if base == "" {
			base = "https://generativelanguage.googleapis.com/v1beta"
		}
		return &gemini{key: cfg.APIKey, model: model, base: strings.TrimRight(base, "/"), client: client}, nil
	case "openai":
		model := cfg.Model
		if model == "" {
			model = "gpt-4.1-mini"
		}
		base := cfg.BaseURL
		if base == "" {
			base = "https://api.openai.com/v1"
		}
		return &openAI{key: cfg.APIKey, model: model, base: strings.TrimRight(base, "/"), client: client}, nil
	default:
		return nil, fmt.Errorf("AI_PROVIDER %q belum didukung (pakai gemini atau openai)", cfg.Provider)
	}
}

// ErrModelUnavailable berarti penyedia LLM menolak atau gagal menjawab.
var ErrModelUnavailable = errors.New("model unavailable")

func postJSON(ctx context.Context, client *http.Client, url string, headers map[string]string, body any, dst any) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrModelUnavailable, err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return fmt.Errorf("%w: read body: %v", ErrModelUnavailable, err)
	}
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		snippet := string(raw)
		if len(snippet) > 400 {
			snippet = snippet[:400]
		}
		return fmt.Errorf("%w: HTTP %d: %s", ErrModelUnavailable, resp.StatusCode, snippet)
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		return fmt.Errorf("%w: decode: %v", ErrModelUnavailable, err)
	}
	return nil
}

// Gemini ---------------------------------------------------------------------

type gemini struct {
	key, model, base string
	client           *http.Client
}

type geminiPart struct {
	Text             string          `json:"text,omitempty"`
	FunctionCall     *geminiCall     `json:"functionCall,omitempty"`
	FunctionResponse *geminiResponse `json:"functionResponse,omitempty"`
	Thought          bool            `json:"thought,omitempty"`
	ThoughtSignature string          `json:"thoughtSignature,omitempty"`
	InlineData       *geminiBlob     `json:"inlineData,omitempty"`
	FileData         *geminiFile     `json:"fileData,omitempty"`
}

type geminiBlob struct {
	MimeType string `json:"mimeType"`
	Data     string `json:"data"`
}

type geminiFile struct {
	MimeType string `json:"mimeType"`
	FileURI  string `json:"fileUri"`
}

// geminiImagePart mengubah URL foto menjadi part gambar Gemini: data URL jadi
// inlineData (base64), URL https jadi fileData. Kosong bila bukan gambar.
func geminiImagePart(url string) *geminiPart {
	url = strings.TrimSpace(url)
	if strings.HasPrefix(url, "data:") {
		comma := strings.Index(url, ",")
		if comma < 0 {
			return nil
		}
		mime := strings.SplitN(url[5:comma], ";", 2)[0]
		if mime == "" {
			mime = "image/jpeg"
		}
		return &geminiPart{InlineData: &geminiBlob{MimeType: mime, Data: url[comma+1:]}}
	}
	if strings.HasPrefix(url, "http://") || strings.HasPrefix(url, "https://") {
		return &geminiPart{FileData: &geminiFile{MimeType: "image/jpeg", FileURI: url}}
	}
	return nil
}

type geminiCall struct {
	ID   string          `json:"id,omitempty"`
	Name string          `json:"name"`
	Args json.RawMessage `json:"args,omitempty"`
}

type geminiResponse struct {
	ID       string         `json:"id,omitempty"`
	Name     string         `json:"name"`
	Response map[string]any `json:"response"`
}

type geminiContent struct {
	Role  string       `json:"role"`
	Parts []geminiPart `json:"parts"`
}

const localCallPrefix = "local_call_"

// callID memakai id dari Gemini bila ada; id lokal tidak dikirim balik.
func callID(remote string, index int) string {
	if remote != "" {
		return remote
	}
	return fmt.Sprintf("%s%d", localCallPrefix, index)
}

func geminiContents(history []Message) []geminiContent {
	contents := make([]geminiContent, 0, len(history))
	for _, message := range history {
		switch message.Role {
		case "user":
			parts := []geminiPart{{Text: message.Text}}
			if image := geminiImagePart(message.ImageURL); image != nil {
				parts = append(parts, *image)
			}
			contents = append(contents, geminiContent{Role: "user", Parts: parts})
		case "assistant":
			if len(message.Raw) > 0 {
				var content geminiContent
				if err := json.Unmarshal(message.Raw, &content); err == nil {
					content.Role = "model"
					contents = append(contents, content)
					continue
				}
			}
			parts := []geminiPart{}
			if message.Text != "" {
				parts = append(parts, geminiPart{Text: message.Text})
			}
			for _, call := range message.ToolCalls {
				parts = append(parts, geminiPart{FunctionCall: &geminiCall{Name: call.Name, Args: call.Args}})
			}
			contents = append(contents, geminiContent{Role: "model", Parts: parts})
		case "tool":
			parts := make([]geminiPart, 0, len(message.ToolResults))
			for _, result := range message.ToolResults {
				var response map[string]any
				if err := json.Unmarshal(result.Content, &response); err != nil {
					response = map[string]any{"result": string(result.Content)}
				}
				id := result.CallID
				if strings.HasPrefix(id, localCallPrefix) {
					id = ""
				}
				parts = append(parts, geminiPart{FunctionResponse: &geminiResponse{ID: id, Name: result.Name, Response: response}})
			}
			contents = append(contents, geminiContent{Role: "user", Parts: parts})
		}
	}
	return contents
}

func geminiBody(system string, contents []geminiContent, tools []Tool) map[string]any {
	body := map[string]any{
		"systemInstruction": map[string]any{"parts": []geminiPart{{Text: system}}},
		"contents":          contents,
		"generationConfig":  map[string]any{"temperature": 0.3},
	}
	if len(tools) > 0 {
		declarations := make([]map[string]any, 0, len(tools))
		for _, tool := range tools {
			declarations = append(declarations, map[string]any{
				"name": tool.Name, "description": tool.Description, "parameters": tool.Parameters,
			})
		}
		body["tools"] = []map[string]any{{"functionDeclarations": declarations}}
	}
	return body
}

func (g *gemini) Generate(ctx context.Context, system string, history []Message, tools []Tool) (Message, error) {
	body := geminiBody(system, geminiContents(history), tools)
	var out struct {
		Candidates []struct {
			Content      geminiContent `json:"content"`
			FinishReason string        `json:"finishReason"`
		} `json:"candidates"`
		PromptFeedback struct {
			BlockReason string `json:"blockReason"`
		} `json:"promptFeedback"`
	}
	url := fmt.Sprintf("%s/models/%s:generateContent", g.base, g.model)
	if err := postJSON(ctx, g.client, url, map[string]string{"x-goog-api-key": g.key}, body, &out); err != nil {
		return Message{}, err
	}
	if len(out.Candidates) == 0 {
		if out.PromptFeedback.BlockReason != "" {
			return Message{Role: "assistant", Text: "Maaf, aku tidak bisa membantu permintaan itu."}, nil
		}
		return Message{}, fmt.Errorf("%w: respons tanpa kandidat", ErrModelUnavailable)
	}
	content := out.Candidates[0].Content
	reply := Message{Role: "assistant"}
	var text []string
	for index, part := range content.Parts {
		if part.Thought {
			continue
		}
		if part.FunctionCall != nil {
			args := part.FunctionCall.Args
			if len(args) == 0 {
				args = json.RawMessage(`{}`)
			}
			reply.ToolCalls = append(reply.ToolCalls, ToolCall{
				ID: callID(part.FunctionCall.ID, index), Name: part.FunctionCall.Name, Args: args,
			})
			continue
		}
		if part.Text != "" {
			text = append(text, part.Text)
		}
	}
	reply.Text = strings.TrimSpace(strings.Join(text, ""))
	content.Role = "model"
	if raw, err := json.Marshal(content); err == nil {
		reply.Raw = raw
	}
	return reply, nil
}

// GenerateStream memakai streamGenerateContent?alt=sse; potongan teks diteruskan
// ke onDelta saat tiba, dan part model (termasuk thought signature) disimpan di
// Raw agar langkah function calling berikutnya tetap valid.
func (g *gemini) GenerateStream(ctx context.Context, system string, history []Message, tools []Tool, onDelta func(string)) (Message, error) {
	body := geminiBody(system, geminiContents(history), tools)
	url := fmt.Sprintf("%s/models/%s:streamGenerateContent?alt=sse", g.base, g.model)
	reply := Message{Role: "assistant"}
	var text []string
	var merged []geminiPart
	callIndex := 0
	err := postSSE(ctx, g.client, url, map[string]string{"x-goog-api-key": g.key}, body, func(data []byte) error {
		var chunk struct {
			Candidates []struct {
				Content geminiContent `json:"content"`
			} `json:"candidates"`
		}
		if err := json.Unmarshal(data, &chunk); err != nil || len(chunk.Candidates) == 0 {
			return nil
		}
		for _, part := range chunk.Candidates[0].Content.Parts {
			merged = append(merged, part)
			if part.Thought {
				continue
			}
			if part.FunctionCall != nil {
				args := part.FunctionCall.Args
				if len(args) == 0 {
					args = json.RawMessage(`{}`)
				}
				reply.ToolCalls = append(reply.ToolCalls, ToolCall{
					ID: callID(part.FunctionCall.ID, callIndex), Name: part.FunctionCall.Name, Args: args,
				})
				callIndex++
				continue
			}
			if part.Text != "" {
				text = append(text, part.Text)
				onDelta(part.Text)
			}
		}
		return nil
	})
	if err != nil {
		return Message{}, err
	}
	reply.Text = strings.TrimSpace(strings.Join(text, ""))
	if raw, err := json.Marshal(geminiContent{Role: "model", Parts: merged}); err == nil {
		reply.Raw = raw
	}
	return reply, nil
}

// postSSE mengirim body JSON dan membaca respons Server-Sent Events baris demi
// baris, meneruskan tiap payload "data:" ke onData sampai "[DONE]" atau EOF.
func postSSE(ctx context.Context, client *http.Client, url string, headers map[string]string, body any, onData func([]byte) error) error {
	payload, err := json.Marshal(body)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "text/event-stream")
	for key, value := range headers {
		req.Header.Set(key, value)
	}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrModelUnavailable, err)
	}
	defer resp.Body.Close()
	if resp.StatusCode < 200 || resp.StatusCode > 299 {
		raw, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
		snippet := string(raw)
		if len(snippet) > 400 {
			snippet = snippet[:400]
		}
		return fmt.Errorf("%w: HTTP %d: %s", ErrModelUnavailable, resp.StatusCode, snippet)
	}
	// Scanner dengan batas token 1 MB: satu baris SSE yang sangat panjang
	// (mis. dari server jahat bila AI_BASE_URL diubah) tidak boleh menghabiskan
	// memori tanpa batas. Payload LLM normal jauh di bawah batas ini.
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 64<<10), 1<<20)
	for scanner.Scan() {
		trimmed := strings.TrimSpace(scanner.Text())
		if !strings.HasPrefix(trimmed, "data:") {
			continue
		}
		data := strings.TrimSpace(strings.TrimPrefix(trimmed, "data:"))
		if data == "[DONE]" {
			return nil
		}
		if data != "" {
			if err := onData([]byte(data)); err != nil {
				return err
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return fmt.Errorf("%w: read stream: %v", ErrModelUnavailable, err)
	}
	return nil
}

// OpenAI ---------------------------------------------------------------------

type openAI struct {
	key, model, base string
	client           *http.Client
}

type openAIToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"`
	} `json:"function"`
}

// openAIMessage.Content bertipe any karena pesan user bisa berupa teks biasa
// (string) atau daftar bagian multimodal (teks + image_url) untuk vision.
type openAIMessage struct {
	Role       string           `json:"role"`
	Content    any              `json:"content"`
	ToolCalls  []openAIToolCall `json:"tool_calls,omitempty"`
	ToolCallID string           `json:"tool_call_id,omitempty"`
}

func openAITools(tools []Tool) []map[string]any {
	items := make([]map[string]any, 0, len(tools))
	for _, tool := range tools {
		items = append(items, map[string]any{
			"type":     "function",
			"function": map[string]any{"name": tool.Name, "description": tool.Description, "parameters": tool.Parameters},
		})
	}
	return items
}

func (o *openAI) buildMessages(system string, history []Message) []openAIMessage {
	messages := []openAIMessage{{Role: "system", Content: system}}
	for _, message := range history {
		switch message.Role {
		case "user":
			if url := strings.TrimSpace(message.ImageURL); url != "" {
				parts := []any{
					map[string]any{"type": "text", "text": message.Text},
					map[string]any{"type": "image_url", "image_url": map[string]any{"url": url}},
				}
				messages = append(messages, openAIMessage{Role: "user", Content: parts})
			} else {
				messages = append(messages, openAIMessage{Role: "user", Content: message.Text})
			}
		case "assistant":
			out := openAIMessage{Role: "assistant"}
			if message.Text != "" || len(message.ToolCalls) == 0 {
				out.Content = message.Text
			}
			for _, call := range message.ToolCalls {
				item := openAIToolCall{ID: call.ID, Type: "function"}
				item.Function.Name = call.Name
				item.Function.Arguments = string(call.Args)
				out.ToolCalls = append(out.ToolCalls, item)
			}
			messages = append(messages, out)
		case "tool":
			for _, result := range message.ToolResults {
				messages = append(messages, openAIMessage{Role: "tool", ToolCallID: result.CallID, Content: string(result.Content)})
			}
		}
	}
	return messages
}

func (o *openAI) Generate(ctx context.Context, system string, history []Message, tools []Tool) (Message, error) {
	body := map[string]any{"model": o.model, "messages": o.buildMessages(system, history), "temperature": 0.3}
	if len(tools) > 0 {
		body["tools"] = openAITools(tools)
	}
	var out struct {
		Choices []struct {
			Message openAIMessage `json:"message"`
		} `json:"choices"`
	}
	if err := postJSON(ctx, o.client, o.base+"/chat/completions", map[string]string{"Authorization": "Bearer " + o.key}, body, &out); err != nil {
		return Message{}, err
	}
	if len(out.Choices) == 0 {
		return Message{}, fmt.Errorf("%w: respons tanpa pilihan", ErrModelUnavailable)
	}
	choice := out.Choices[0].Message
	reply := Message{Role: "assistant"}
	if content, ok := choice.Content.(string); ok {
		reply.Text = strings.TrimSpace(content)
	}
	for _, call := range choice.ToolCalls {
		args := json.RawMessage(call.Function.Arguments)
		if !json.Valid(args) {
			args = json.RawMessage(`{}`)
		}
		reply.ToolCalls = append(reply.ToolCalls, ToolCall{ID: call.ID, Name: call.Function.Name, Args: args})
	}
	return reply, nil
}

// GenerateStream membaca SSE chat/completions: potongan teks diteruskan ke
// onDelta, dan fragmen tool_calls dirakit per index menjadi ToolCall utuh.
func (o *openAI) GenerateStream(ctx context.Context, system string, history []Message, tools []Tool, onDelta func(string)) (Message, error) {
	body := map[string]any{"model": o.model, "messages": o.buildMessages(system, history), "temperature": 0.3, "stream": true}
	if len(tools) > 0 {
		body["tools"] = openAITools(tools)
	}
	reply := Message{Role: "assistant"}
	var text strings.Builder
	calls := map[int]*ToolCall{}
	order := make([]int, 0)
	err := postSSE(ctx, o.client, o.base+"/chat/completions", map[string]string{"Authorization": "Bearer " + o.key}, body, func(data []byte) error {
		var chunk struct {
			Choices []struct {
				Delta struct {
					Content   string `json:"content"`
					ToolCalls []struct {
						Index    int    `json:"index"`
						ID       string `json:"id"`
						Function struct {
							Name      string `json:"name"`
							Arguments string `json:"arguments"`
						} `json:"function"`
					} `json:"tool_calls"`
				} `json:"delta"`
			} `json:"choices"`
		}
		if err := json.Unmarshal(data, &chunk); err != nil || len(chunk.Choices) == 0 {
			return nil
		}
		delta := chunk.Choices[0].Delta
		if delta.Content != "" {
			text.WriteString(delta.Content)
			onDelta(delta.Content)
		}
		for _, tc := range delta.ToolCalls {
			call, ok := calls[tc.Index]
			if !ok {
				call = &ToolCall{}
				calls[tc.Index] = call
				order = append(order, tc.Index)
			}
			if tc.ID != "" {
				call.ID = tc.ID
			}
			if tc.Function.Name != "" {
				call.Name = tc.Function.Name
			}
			if tc.Function.Arguments != "" {
				call.Args = append(call.Args, tc.Function.Arguments...)
			}
		}
		return nil
	})
	if err != nil {
		return Message{}, err
	}
	reply.Text = strings.TrimSpace(text.String())
	for _, index := range order {
		call := calls[index]
		if len(call.Args) == 0 || !json.Valid(call.Args) {
			call.Args = json.RawMessage(`{}`)
		}
		reply.ToolCalls = append(reply.ToolCalls, *call)
	}
	return reply, nil
}
