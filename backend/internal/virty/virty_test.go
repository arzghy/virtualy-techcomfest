package virty

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"virtualy/backend/internal/auth"
	"virtualy/backend/internal/dashboard"
)

const (
	ownerID    = "11111111-1111-4111-8111-111111111111"
	strangerID = "22222222-2222-4222-8222-222222222222"
	otherOwner = "33333333-3333-4333-8333-333333333333"
	myStore    = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
	theirStore = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
	myShirt    = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1"
	myJacket   = "c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2"
	theirShirt = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1"
)

// fakeStore mengimplementasikan Data dan ProductStore di memori.
type fakeStore struct {
	owners   map[string]string // storeID -> ownerID
	names    map[string]string
	products map[string][]dashboard.Product
	nextID   int
}

func newFakeStore() *fakeStore {
	appearance := dashboard.Appearance{PrimaryColor: "#FFFFFF", SecondaryColor: "#CCCCCC", TextureMode: "plain"}
	return &fakeStore{
		owners: map[string]string{myStore: ownerID, theirStore: otherOwner},
		names:  map[string]string{myStore: "Butik Senja", theirStore: "Toko Fajar"},
		products: map[string][]dashboard.Product{
			myStore: {
				{ID: myShirt, StoreID: myStore, Name: "Kemeja Linen", Category: "kemeja_panjang", Price: 150000, Stock: 4, Sizes: "M, L", Appearance: appearance},
				{ID: myJacket, StoreID: myStore, Name: "Jaket Denim", Category: "jaket", Price: 300000, Stock: 2, Sizes: "L", Appearance: appearance},
			},
			theirStore: {
				{ID: theirShirt, StoreID: theirStore, Name: "Kemeja Batik", Category: "kemeja_panjang", Price: 200000, Stock: 9, Sizes: "M", Appearance: appearance},
			},
		},
	}
}

func (f *fakeStore) SearchProducts(_ context.Context, filter ProductFilter) ([]ProductHit, error) {
	hits := []ProductHit{}
	for storeID, items := range f.products {
		for _, item := range items {
			if filter.ID != "" && item.ID != filter.ID {
				continue
			}
			if filter.Category != "" && item.Category != filter.Category {
				continue
			}
			hits = append(hits, toHit(item, f.names[storeID]))
		}
	}
	return hits, nil
}

func (f *fakeStore) SearchStores(context.Context, StoreFilter) ([]StoreHit, error) {
	return []StoreHit{{ID: theirStore, Name: "Toko Fajar", RatingAvg: 4.8}}, nil
}

func (f *fakeStore) StoreDetail(context.Context, string, string) (StoreDetail, error) {
	return StoreDetail{}, ErrNotFound
}

func (f *fakeStore) Summary(context.Context, string, []string) (map[string]any, error) {
	return map[string]any{"total_stores": len(f.owners)}, nil
}

func (f *fakeStore) OwnedStores(_ context.Context, userID string) ([]StoreRef, error) {
	refs := []StoreRef{}
	for storeID, owner := range f.owners {
		if owner == userID {
			refs = append(refs, StoreRef{ID: storeID, Name: f.names[storeID]})
		}
	}
	return refs, nil
}

func (f *fakeStore) ListProducts(_ context.Context, storeID string) ([]dashboard.Product, error) {
	return append([]dashboard.Product(nil), f.products[storeID]...), nil
}

func (f *fakeStore) GetProduct(_ context.Context, storeID, productID string) (dashboard.Product, error) {
	for _, item := range f.products[storeID] {
		if item.ID == productID {
			return item, nil
		}
	}
	return dashboard.Product{}, dashboard.ErrNotFound
}

func (f *fakeStore) CreateProduct(_ context.Context, storeID string, input dashboard.ProductInput) (dashboard.Product, error) {
	f.nextID++
	product := dashboard.Product{
		ID: "e0e0e0e0-e0e0-4e0e-8e0e-00000000000" + string(rune('0'+f.nextID)), StoreID: storeID,
		Name: input.Name, Category: input.Category, Price: input.Price, Stock: input.Stock, Sizes: input.Sizes,
		DiscountPercent: input.DiscountPercent, ColorName: input.ColorName, Appearance: input.Appearance,
	}
	f.products[storeID] = append(f.products[storeID], product)
	return product, nil
}

func (f *fakeStore) UpdateProduct(_ context.Context, storeID, productID string, input dashboard.ProductInput) (dashboard.Product, error) {
	for index, item := range f.products[storeID] {
		if item.ID == productID {
			item.Name, item.Category, item.Price, item.Stock = input.Name, input.Category, input.Price, input.Stock
			item.Sizes, item.DiscountPercent, item.ColorName, item.Appearance = input.Sizes, input.DiscountPercent, input.ColorName, input.Appearance
			f.products[storeID][index] = item
			return item, nil
		}
	}
	return dashboard.Product{}, dashboard.ErrNotFound
}

func (f *fakeStore) DeleteProduct(_ context.Context, storeID, productID string) error {
	items := f.products[storeID]
	for index, item := range items {
		if item.ID == productID {
			f.products[storeID] = append(items[:index], items[index+1:]...)
			return nil
		}
	}
	return dashboard.ErrNotFound
}

// scriptedModel memutar respons yang sudah ditentukan dan mencatat tool yang ditawarkan.
type scriptedModel struct {
	steps   []func(history []Message) Message
	offered [][]string
	results []json.RawMessage
}

func (m *scriptedModel) Generate(_ context.Context, _ string, history []Message, tools []Tool) (Message, error) {
	names := []string{}
	for _, tool := range tools {
		names = append(names, tool.Name)
	}
	m.offered = append(m.offered, names)
	if last := history[len(history)-1]; last.Role == "tool" {
		for _, result := range last.ToolResults {
			m.results = append(m.results, result.Content)
		}
	}
	index := len(m.offered) - 1
	if index >= len(m.steps) {
		return Message{Role: "assistant", Text: "selesai"}, nil
	}
	return m.steps[index](history), nil
}

func call(name, args string) func([]Message) Message {
	return func([]Message) Message {
		return Message{Role: "assistant", ToolCalls: []ToolCall{{ID: "c1", Name: name, Args: json.RawMessage(args)}}}
	}
}

func say(text string) func([]Message) Message {
	return func([]Message) Message { return Message{Role: "assistant", Text: text} }
}

func resultField(t *testing.T, raw json.RawMessage, key string) any {
	t.Helper()
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatalf("decode tool result: %v", err)
	}
	return payload[key]
}

func contains(list []string, value string) bool {
	for _, item := range list {
		if item == value {
			return true
		}
	}
	return false
}

func TestStrangerGetsOnlyReadToolsAndWriteIsRejected(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_product", `{"name":"Kaos","category_template":"kaos_pendek","price":100000,"stock":3}`),
		say("Maaf, kamu belum punya toko."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "tambah kaos"})
	if err != nil {
		t.Fatal(err)
	}
	if contains(model.offered[0], "create_product") || !contains(model.offered[0], "search_products") {
		t.Fatalf("stranger offered tools = %v", model.offered[0])
	}
	if got := resultField(t, model.results[0], "error"); got != "FORBIDDEN_NOT_OWNER" {
		t.Fatalf("write by stranger = %v, want FORBIDDEN_NOT_OWNER", got)
	}
	if len(data.products[myStore]) != 2 || len(response.UIActions) != 0 {
		t.Fatalf("stranger changed data: products=%d actions=%v", len(data.products[myStore]), response.UIActions)
	}
}

func TestOwnerCreatesProductWithAttachedPhoto(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_product", `{"name":"Kaos Batik Senja","category_template":"kaos_pendek","price":120000,"stock":10,"sizes":["M","L","XL"],"color_name":"Merah"}`),
		say("Kaos Batik Senja sudah terpajang!"),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	texture := "https://example.supabase.co/storage/v1/object/public/fabric-textures/motif.png"
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message:    "tambahkan kaos ini",
		Context:    ChatContext{ActiveView: "store", ActiveStoreID: myStore},
		Attachment: &Attachment{PrimaryColor: "#123456", SecondaryColor: "#0a1b2c", TextureMode: "pattern", PatternTexture: &texture},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !contains(model.offered[0], "create_product") {
		t.Fatalf("owner not offered write tools: %v", model.offered[0])
	}
	created := data.products[myStore][2]
	if created.Appearance.PrimaryColor != "#123456" || created.Appearance.TextureMode != "pattern" || created.Sizes != "M, L, XL" {
		t.Fatalf("created product = %+v", created)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "REFRESH_3D_STORE" || response.UIActions[0].FocusCategory != "kaos_pendek" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if len(response.Cards.Products) != 1 || response.Cards.Products[0].FinalPrice != 120000 {
		t.Fatalf("cards = %+v", response.Cards)
	}
}

func TestOwnerCannotTouchAnotherStoresProduct(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("update_product", `{"product_id":"`+theirShirt+`","price":1000}`),
		say("Aku hanya bisa mengubah produk di tokomu."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "ubah harga kemeja batik"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "FORBIDDEN_NOT_OWNER" {
		t.Fatalf("update other store = %v", got)
	}
	if data.products[theirStore][0].Price != 200000 {
		t.Fatal("other store's product changed")
	}
	// Konfirmasi hapus langsung juga ditolak untuk produk toko lain.
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteID: theirShirt})
	if err != nil {
		t.Fatal(err)
	}
	if len(data.products[theirStore]) != 1 || !strings.Contains(response.Reply, "tokomu sendiri") {
		t.Fatalf("delete other store: reply=%q products=%d", response.Reply, len(data.products[theirStore]))
	}
}

func TestDeleteNeedsExplicitConfirmation(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("delete_product", `{"product_id":"`+myJacket+`","confirmed":true}`),
		say("Tekan tombol konfirmasi untuk menghapus Jaket Denim."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus jaket denim"})
	if err != nil {
		t.Fatal(err)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("model deleted a product without the user's confirmation")
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.ProductName != "Jaket Denim" {
		t.Fatalf("confirm_delete = %+v", response.ConfirmDelete)
	}

	// Pengguna lain tidak bisa memakai tombol konfirmasi itu.
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{ConfirmDeleteID: myJacket}); err != nil {
		t.Fatal(err)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("stranger confirmed a delete")
	}

	confirmed, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteID: myJacket})
	if err != nil {
		t.Fatal(err)
	}
	if len(data.products[myStore]) != 1 || len(confirmed.UIActions) != 1 || !contains(confirmed.ExecutedTools, "delete_product") {
		t.Fatalf("confirmed delete: products=%d response=%+v", len(data.products[myStore]), confirmed)
	}
}

func TestBulkDiscountOnCategory(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("bulk_update_my_products", `{"filter_category":"kemeja_panjang","set_discount_percent":20,"adjust_stock_delta":-10}`),
		say("Diskon 20% sudah aktif."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "diskon 20% semua kemeja"}); err != nil {
		t.Fatal(err)
	}
	shirt, jacket := data.products[myStore][0], data.products[myStore][1]
	if shirt.DiscountPercent != 20 || shirt.Stock != 0 || jacket.DiscountPercent != 0 {
		t.Fatalf("bulk update: shirt=%+v jacket=%+v", shirt, jacket)
	}
	if got := resultField(t, model.results[0], "ok"); got != true {
		t.Fatalf("bulk result = %s", model.results[0])
	}
}

func TestToolLoopStopsAfterFiveSteps(t *testing.T) {
	data := newFakeStore()
	steps := []func([]Message) Message{}
	for i := 0; i < 10; i++ {
		steps = append(steps, call("search_stores", `{}`))
	}
	model := &scriptedModel{steps: steps}
	agent := &Agent{Model: model, Data: data, Products: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "toko"})
	if err != nil {
		t.Fatal(err)
	}
	if len(model.offered) != maxToolSteps+1 || len(model.offered[maxToolSteps]) != 0 {
		t.Fatalf("model calls = %d, last offered = %v", len(model.offered), model.offered[len(model.offered)-1])
	}
	if response.Reply == "" || len(response.Cards.Stores) != 1 {
		t.Fatalf("response = %+v", response)
	}
}

func TestColorAndPriceHelpers(t *testing.T) {
	cases := map[string]string{"Merah Muda": "#E8A0B4", "navy": "#1E3A5F", "Biru muda": "#8FCDF3", "merah": "#C0392B"}
	for name, want := range cases {
		if got, _ := colorHexFor(name); got != want {
			t.Errorf("colorHexFor(%q) = %s, want %s", name, got, want)
		}
	}
	if got := FinalPrice(99999, 15); got != 84999 {
		t.Errorf("FinalPrice = %d", got)
	}
	if got := shade("#FFFFFF", 0.5); got != "#808080" {
		t.Errorf("shade = %s", got)
	}
}

func TestGeminiRequestAndFunctionCall(t *testing.T) {
	var bodies []map[string]any
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("x-goog-api-key") != "k" || !strings.HasSuffix(r.URL.Path, "/models/gemini-test:generateContent") {
			t.Errorf("unexpected request %s key=%q", r.URL.Path, r.Header.Get("x-goog-api-key"))
		}
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		bodies = append(bodies, body)
		if len(bodies) == 1 {
			_, _ = io.WriteString(w, `{"candidates":[{"content":{"role":"model","parts":[{"functionCall":{"name":"search_stores","args":{"query":"senja"}},"thoughtSignature":"sig"}]}}]}`)
			return
		}
		_, _ = io.WriteString(w, `{"candidates":[{"content":{"role":"model","parts":[{"text":"Ketemu!"}]}}]}`)
	}))
	defer server.Close()
	model, err := NewModel(ModelConfig{Provider: "gemini", APIKey: "k", Model: "gemini-test", BaseURL: server.URL})
	if err != nil {
		t.Fatal(err)
	}
	history := []Message{{Role: "user", Text: "cari toko senja"}}
	first, err := model.Generate(context.Background(), "sys", history, ReadTools())
	if err != nil {
		t.Fatal(err)
	}
	if len(first.ToolCalls) != 1 || first.ToolCalls[0].Name != "search_stores" || string(first.ToolCalls[0].Args) != `{"query":"senja"}` {
		t.Fatalf("tool calls = %+v", first.ToolCalls)
	}
	tools := bodies[0]["tools"].([]any)[0].(map[string]any)["functionDeclarations"].([]any)
	if len(tools) != len(ReadTools()) {
		t.Fatalf("declarations = %d", len(tools))
	}
	history = append(history, first, Message{Role: "tool", ToolResults: []ToolResult{{CallID: first.ToolCalls[0].ID, Name: "search_stores", Content: json.RawMessage(`{"ok":true}`)}}})
	second, err := model.Generate(context.Background(), "sys", history, ReadTools())
	if err != nil {
		t.Fatal(err)
	}
	if second.Text != "Ketemu!" {
		t.Fatalf("text = %q", second.Text)
	}
	encoded, _ := json.Marshal(bodies[1]["contents"])
	if !strings.Contains(string(encoded), `"thoughtSignature":"sig"`) || !strings.Contains(string(encoded), `"functionResponse"`) {
		t.Fatalf("second request contents = %s", encoded)
	}
}

func TestOpenAIToolCalls(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer k" || r.URL.Path != "/chat/completions" {
			t.Errorf("unexpected request %s", r.URL.Path)
		}
		_, _ = io.WriteString(w, `{"choices":[{"message":{"role":"assistant","content":null,"tool_calls":[{"id":"call_9","type":"function","function":{"name":"search_products","arguments":"{\"query\":\"jaket\"}"}}]}}]}`)
	}))
	defer server.Close()
	model, err := NewModel(ModelConfig{Provider: "openai", APIKey: "k", Model: "m", BaseURL: server.URL})
	if err != nil {
		t.Fatal(err)
	}
	reply, err := model.Generate(context.Background(), "sys", []Message{{Role: "user", Text: "jaket"}}, ReadTools())
	if err != nil {
		t.Fatal(err)
	}
	if len(reply.ToolCalls) != 1 || reply.ToolCalls[0].ID != "call_9" || string(reply.ToolCalls[0].Args) != `{"query":"jaket"}` {
		t.Fatalf("reply = %+v", reply)
	}
}

func TestElevenLabsRetriesWithoutKeyterms(t *testing.T) {
	var attempts []map[string][]string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("xi-api-key") != "k" || r.URL.Path != "/v1/speech-to-text" {
			t.Errorf("unexpected request %s", r.URL.Path)
		}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		attempts = append(attempts, r.MultipartForm.Value)
		if _, _, err := r.FormFile("file"); err != nil {
			t.Errorf("file missing: %v", err)
		}
		if len(r.MultipartForm.Value["keyterms"]) > 0 {
			w.WriteHeader(http.StatusUnprocessableEntity)
			_, _ = io.WriteString(w, `{"detail":"keyterms not supported"}`)
			return
		}
		_, _ = io.WriteString(w, `{"text":" cari jaket denim "}`)
	}))
	defer server.Close()
	stt := &ElevenLabs{APIKey: "k", Model: "scribe_v3", Language: "ind", BaseURL: server.URL}
	text, err := stt.Transcribe(context.Background(), []byte("audio"), "rekaman.webm", "audio/webm")
	if err != nil {
		t.Fatal(err)
	}
	if text != "cari jaket denim" || len(attempts) != 2 {
		t.Fatalf("text=%q attempts=%d", text, len(attempts))
	}
	if attempts[0]["model_id"][0] != "scribe_v3" || attempts[0]["language_code"][0] != "ind" {
		t.Fatalf("first attempt = %v", attempts[0])
	}
}

type fakeSTT struct{ calls int }

func (f *fakeSTT) Transcribe(context.Context, []byte, string, string) (string, error) {
	f.calls++
	return "halo virty", nil
}

func withUser(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		next.ServeHTTP(w, r.WithContext(auth.ContextWithUser(r.Context(), auth.User{ID: ownerID})))
	})
}

func TestHandlers(t *testing.T) {
	stt := &fakeSTT{}
	mux := http.NewServeMux()
	Register(mux, Options{STT: stt, Now: func() time.Time { return time.Unix(0, 0) }}, withUser)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/virty/status", nil))
	if strings.TrimSpace(rec.Body.String()) != `{"chat":false,"stt":true}` {
		t.Fatalf("status = %s", rec.Body.String())
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/v1/virty/chat", strings.NewReader(`{"message":"hai"}`)))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("chat disabled = %d", rec.Code)
	}

	upload := func(size int, contentType string) *httptest.ResponseRecorder {
		var body strings.Builder
		boundary := "XBOUNDARY"
		body.WriteString("--" + boundary + "\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"a.webm\"\r\nContent-Type: " + contentType + "\r\n\r\n")
		body.WriteString(strings.Repeat("a", size))
		body.WriteString("\r\n--" + boundary + "--\r\n")
		req := httptest.NewRequest(http.MethodPost, "/api/v1/virty/stt", strings.NewReader(body.String()))
		req.Header.Set("Content-Type", "multipart/form-data; boundary="+boundary)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	if rec := upload(10, "audio/webm"); rec.Code != http.StatusUnprocessableEntity {
		t.Fatalf("short audio = %d %s", rec.Code, rec.Body.String())
	}
	if rec := upload(4096, "video/mp4"); rec.Code != http.StatusUnsupportedMediaType {
		t.Fatalf("bad type = %d", rec.Code)
	}
	if rec := upload(4096, "audio/webm;codecs=opus"); rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "halo virty") {
		t.Fatalf("stt = %d %s", rec.Code, rec.Body.String())
	}

	// Batas 20 permintaan per menit per pengguna.
	for i := 0; i < rateLimitRequests; i++ {
		upload(4096, "audio/webm")
	}
	if rec := upload(4096, "audio/webm"); rec.Code != http.StatusTooManyRequests {
		t.Fatalf("rate limit = %d", rec.Code)
	}
}
