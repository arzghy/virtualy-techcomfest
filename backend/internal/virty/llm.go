package virty

import (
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

func (g *gemini) Generate(ctx context.Context, system string, history []Message, tools []Tool) (Message, error) {
	contents := make([]geminiContent, 0, len(history))
	for _, message := range history {
		switch message.Role {
		case "user":
			contents = append(contents, geminiContent{Role: "user", Parts: []geminiPart{{Text: message.Text}}})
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

type openAIMessage struct {
	Role       string           `json:"role"`
	Content    *string          `json:"content"`
	ToolCalls  []openAIToolCall `json:"tool_calls,omitempty"`
	ToolCallID string           `json:"tool_call_id,omitempty"`
}

func (o *openAI) Generate(ctx context.Context, system string, history []Message, tools []Tool) (Message, error) {
	text := func(value string) *string { return &value }
	messages := []openAIMessage{{Role: "system", Content: text(system)}}
	for _, message := range history {
		switch message.Role {
		case "user":
			messages = append(messages, openAIMessage{Role: "user", Content: text(message.Text)})
		case "assistant":
			out := openAIMessage{Role: "assistant"}
			if message.Text != "" || len(message.ToolCalls) == 0 {
				out.Content = text(message.Text)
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
				messages = append(messages, openAIMessage{Role: "tool", ToolCallID: result.CallID, Content: text(string(result.Content))})
			}
		}
	}
	body := map[string]any{"model": o.model, "messages": messages, "temperature": 0.3}
	if len(tools) > 0 {
		items := make([]map[string]any, 0, len(tools))
		for _, tool := range tools {
			items = append(items, map[string]any{
				"type":     "function",
				"function": map[string]any{"name": tool.Name, "description": tool.Description, "parameters": tool.Parameters},
			})
		}
		body["tools"] = items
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
	if choice.Content != nil {
		reply.Text = strings.TrimSpace(*choice.Content)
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
