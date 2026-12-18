package virty

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"virtualy/backend/internal/auth"
	"virtualy/backend/internal/dashboard"
	"virtualy/backend/internal/ratelimit"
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

// fakeStore mengimplementasikan Data, ProductStore, dan StoreWriter di memori.
// Penghapusan bersifat soft delete: yang dihapus diarsipkan agar bisa dipulihkan.
type fakeStore struct {
	owners           map[string]string // storeID -> ownerID
	names            map[string]string
	storeData        map[string]dashboard.Store
	products         map[string][]dashboard.Product
	inactiveStores   map[string]dashboard.Store
	inactiveProducts map[string][]dashboard.Product
	nextID           int
	lastStoreFilter  StoreFilter
	// hasOrders menandai toko yang punya riwayat pesanan; PurgeStore menolaknya
	// seperti FK ON DELETE RESTRICT di database.
	hasOrders map[string]bool
}

func newFakeStore() *fakeStore {
	appearance := dashboard.Appearance{PrimaryColor: "#FFFFFF", SecondaryColor: "#CCCCCC", TextureMode: "plain"}
	location := dashboard.GeoPoint{Type: "Point", Coordinates: [2]float64{107.6, -6.9}}
	return &fakeStore{
		owners: map[string]string{myStore: ownerID, theirStore: otherOwner},
		names:  map[string]string{myStore: "Butik Senja", theirStore: "Toko Fajar"},
		storeData: map[string]dashboard.Store{
			myStore: {ID: myStore, OwnerID: ownerID, Name: "Butik Senja", Address: "Jl. Senja No. 1, Bandung", FacadeColor: "#4169E1", Location: location, Longitude: 107.6, Latitude: -6.9},
			theirStore: {ID: theirStore, OwnerID: otherOwner, Name: "Toko Fajar", Address: "Jl. Fajar No. 2, Bogor", FacadeColor: "#E4572E", Location: location, Longitude: 106.8, Latitude: -6.6},
		},
		products: map[string][]dashboard.Product{
			myStore: {
				{ID: myShirt, StoreID: myStore, Name: "Kemeja Linen", Category: "kemeja_panjang", Price: 150000, Stock: 4, Sizes: "M, L", Appearance: appearance},
				{ID: myJacket, StoreID: myStore, Name: "Jaket Denim", Category: "jaket", Price: 300000, Stock: 2, Sizes: "L", Appearance: appearance},
			},
			theirStore: {
				{ID: theirShirt, StoreID: theirStore, Name: "Kemeja Batik", Category: "kemeja_panjang", Price: 200000, Stock: 9, Sizes: "M", Appearance: appearance},
			},
		},
		inactiveStores:   map[string]dashboard.Store{},
		inactiveProducts: map[string][]dashboard.Product{},
		hasOrders:        map[string]bool{},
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

func (f *fakeStore) SearchStores(_ context.Context, filter StoreFilter) ([]StoreHit, error) {
	f.lastStoreFilter = filter
	if filter.Region == "" {
		return []StoreHit{{ID: theirStore, Name: "Toko Fajar", RatingAvg: 4.8}}, nil
	}
	hits := []StoreHit{}
	for id, store := range f.storeData {
		if strings.Contains(strings.ToLower(store.Address), strings.ToLower(filter.Region)) {
			hits = append(hits, StoreHit{ID: id, Name: f.names[id], RatingAvg: 4.8})
		}
	}
	return hits, nil
}

func (f *fakeStore) StoreDetail(_ context.Context, storeID, storeName string) (StoreDetail, error) {
	for id, name := range f.names {
		if (storeID != "" && id == storeID) || (storeID == "" && storeName != "" && strings.EqualFold(name, storeName)) {
			return StoreDetail{Store: StoreHit{ID: id, Name: name}}, nil
		}
	}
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
		DiscountPercent: input.DiscountPercent, ColorName: input.ColorName, ImageURL: input.ImageURL, Appearance: input.Appearance,
	}
	f.products[storeID] = append(f.products[storeID], product)
	return product, nil
}

func (f *fakeStore) UpdateProduct(_ context.Context, storeID, productID string, input dashboard.ProductInput) (dashboard.Product, error) {
	for index, item := range f.products[storeID] {
		if item.ID == productID {
			item.Name, item.Category, item.Price, item.Stock = input.Name, input.Category, input.Price, input.Stock
			item.Sizes, item.DiscountPercent, item.ColorName, item.ImageURL, item.Appearance = input.Sizes, input.DiscountPercent, input.ColorName, input.ImageURL, input.Appearance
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
			f.inactiveProducts[storeID] = append(f.inactiveProducts[storeID], item)
			return nil
		}
	}
	return dashboard.ErrNotFound
}

func (f *fakeStore) RestoreProducts(_ context.Context, storeID, keyword, category string) ([]dashboard.Product, error) {
	restored := []dashboard.Product{}
	remaining := []dashboard.Product{}
	for _, item := range f.inactiveProducts[storeID] {
		if keyword != "" && !strings.Contains(strings.ToLower(item.Name), keyword) {
			remaining = append(remaining, item)
			continue
		}
		if category != "" && item.Category != category {
			remaining = append(remaining, item)
			continue
		}
		restored = append(restored, item)
		f.products[storeID] = append(f.products[storeID], item)
	}
	f.inactiveProducts[storeID] = remaining
	return restored, nil
}

func (f *fakeStore) CreateStore(_ context.Context, ownerID string, input dashboard.StoreInput) (dashboard.Store, error) {
	f.nextID++
	id := "f0f0f0f0-f0f0-4f0f-8f0f-" + strings.Repeat("0", 11) + string(rune('0'+f.nextID))
	f.owners[id] = ownerID
	f.names[id] = input.Name
	store := dashboard.Store{
		ID: id, OwnerID: ownerID, Name: input.Name, Address: input.Address,
		FacadeColor: input.FacadeColor, ImageURL: input.ImageURL, Location: input.Location,
		Longitude: input.Location.Coordinates[0], Latitude: input.Location.Coordinates[1],
	}
	f.storeData[id] = store
	return store, nil
}

func (f *fakeStore) GetStore(_ context.Context, storeID string) (dashboard.Store, error) {
	if store, ok := f.storeData[storeID]; ok {
		return store, nil
	}
	return dashboard.Store{}, dashboard.ErrNotFound
}

func (f *fakeStore) UpdateStore(_ context.Context, storeID string, input dashboard.StoreInput) (dashboard.Store, error) {
	store, ok := f.storeData[storeID]
	if !ok {
		return dashboard.Store{}, dashboard.ErrNotFound
	}
	store.Name, store.Address, store.FacadeColor, store.ImageURL, store.Location = input.Name, input.Address, input.FacadeColor, input.ImageURL, input.Location
	store.Longitude, store.Latitude = input.Location.Coordinates[0], input.Location.Coordinates[1]
	f.storeData[storeID] = store
	f.names[storeID] = store.Name
	return store, nil
}

func (f *fakeStore) UpdateStoreTheme(_ context.Context, storeID string, theme *dashboard.StoreTheme) (dashboard.Store, error) {
	store, ok := f.storeData[storeID]
	if !ok {
		return dashboard.Store{}, dashboard.ErrNotFound
	}
	store.Theme = theme
	f.storeData[storeID] = store
	return store, nil
}

func (f *fakeStore) DeleteStore(_ context.Context, storeID string) error {
	store, ok := f.storeData[storeID]
	if !ok {
		return dashboard.ErrNotFound
	}
	f.inactiveStores[storeID] = store
	delete(f.storeData, storeID)
	delete(f.owners, storeID)
	delete(f.names, storeID)
	return nil
}

// PurgeStore meniru hard delete: baris toko dan produknya hilang permanen.
// Toko yang punya riwayat pesanan ditolak (ErrStoreHasOrders), sama seperti
// FK ON DELETE RESTRICT pada orders.store_id.
func (f *fakeStore) PurgeStore(_ context.Context, storeID string) error {
	if _, ok := f.storeData[storeID]; !ok {
		return dashboard.ErrNotFound
	}
	if f.hasOrders[storeID] {
		return dashboard.ErrStoreHasOrders
	}
	delete(f.storeData, storeID)
	delete(f.owners, storeID)
	delete(f.names, storeID)
	delete(f.products, storeID)
	delete(f.inactiveProducts, storeID)
	delete(f.inactiveStores, storeID)
	return nil
}

func (f *fakeStore) RestoreStore(_ context.Context, ownerID string) (dashboard.Store, error) {
	for storeID, store := range f.inactiveStores {
		if store.OwnerID != ownerID {
			continue
		}
		delete(f.inactiveStores, storeID)
		f.storeData[storeID] = store
		f.owners[storeID] = ownerID
		f.names[storeID] = store.Name
		return store, nil
	}
	return dashboard.Store{}, dashboard.ErrNotFound
}

func (f *fakeStore) SalesSummary(_ context.Context, storeIDs []string, period string) (map[string]any, error) {
	return map[string]any{"period": period, "stores": len(storeIDs), "revenue": 450000, "transactions": 3}, nil
}

func (f *fakeStore) BuyerOrders(_ context.Context, _ string, _ int) ([]OrderSummary, error) {
	return []OrderSummary{{
		Code: "VLT-001", Status: "paid", StoreName: "Toko Fajar", Total: 200000,
		Items: []OrderLineSummary{{Name: "Kemeja Batik", Quantity: 1, Size: "M"}}, CreatedAt: "2026-12-01T10:00:00Z",
	}}, nil
}

func (f *fakeStore) StoreOrders(_ context.Context, storeID string, _ int) ([]OrderSummary, error) {
	return []OrderSummary{{
		Code: "VLT-002", Status: "paid", StoreName: f.names[storeID], Total: 150000,
		Items: []OrderLineSummary{{Name: "Kemeja Linen", Quantity: 1, Size: "L"}}, CreatedAt: "2026-12-02T10:00:00Z",
	}}, nil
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
	if value, ok := payload[key]; ok {
		return value
	}
	// Hasil sukses dibungkus {"ok":true,"result":...}; kegagalan tetap di level
	// atas ({"ok":false,"error":"CODE"}), jadi kedua bentuk harus terbaca.
	if nested, ok := payload["result"].(map[string]any); ok {
		return nested[key]
	}
	return nil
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
		call("create_product", `{"name":"Kaos Batik Senja","category_template":"kaos_pendek","price":120000,"stock":10,"sizes":["M","L","XL"]}`),
		say("Kaos Batik Senja sudah terpajang!"),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	texture := "https://example.supabase.co/storage/v1/object/public/fabric-textures/motif.png"
	photo := "https://example.supabase.co/storage/v1/object/public/product-photos/kaos.jpg"
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message:    "tambahkan kaos ini",
		Context:    ChatContext{ActiveView: "store", ActiveStoreID: myStore},
		Attachment: &Attachment{PrimaryColor: "#123456", SecondaryColor: "#0a1b2c", TextureMode: "pattern", PatternTexture: &texture, ImageURL: photo},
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
	if created.ImageURL == nil || *created.ImageURL != photo {
		t.Fatalf("created product photo = %v, want %s", created.ImageURL, photo)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "REFRESH_3D_STORE" || response.UIActions[0].FocusCategory != "kaos_pendek" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if len(response.Cards.Products) != 1 || response.Cards.Products[0].FinalPrice != 120000 {
		t.Fatalf("cards = %+v", response.Cards)
	}
	if response.Cards.Products[0].ImageURL == nil || *response.Cards.Products[0].ImageURL != photo {
		t.Fatalf("card photo = %v, want %s", response.Cards.Products[0].ImageURL, photo)
	}
}

func TestCreateProductRequiresPhoto(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_product", `{"name":"Kaos","category_template":"kaos_pendek","price":100000,"sizes":["M"],"stock":3}`),
		say("Kirim foto produknya dulu ya."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "tambah kaos tanpa foto"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_PHOTO" {
		t.Fatalf("create without photo = %v, want MISSING_PHOTO", got)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("product created without a photo")
	}
}

func TestCreateProductRequiresSizes(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_product", `{"name":"Kaos","category_template":"kaos_pendek","price":100000,"stock":3}`),
		say("Sebutkan ukurannya dulu ya."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data}
	photo := "https://example.supabase.co/storage/v1/object/public/product-photos/kaos.jpg"
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message:    "tambah kaos tanpa ukuran",
		Attachment: &Attachment{PrimaryColor: "#123456", SecondaryColor: "#0A1B2C", TextureMode: "plain", ImageURL: photo},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_FIELDS" {
		t.Fatalf("create without sizes = %v, want MISSING_FIELDS", got)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("product created without sizes")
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

func TestFinalPriceHelper(t *testing.T) {
	if got := FinalPrice(99999, 15); got != 84999 {
		t.Errorf("FinalPrice = %d", got)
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

func TestGroqTranscribe(t *testing.T) {
	var attempts []map[string][]string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer k" || r.URL.Path != "/openai/v1/audio/transcriptions" {
			t.Errorf("unexpected request %s auth=%q", r.URL.Path, r.Header.Get("Authorization"))
		}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		attempts = append(attempts, r.MultipartForm.Value)
		if _, _, err := r.FormFile("file"); err != nil {
			t.Errorf("file missing: %v", err)
		}
		if len(r.MultipartForm.Value["prompt"]) > 0 {
			w.WriteHeader(http.StatusUnprocessableEntity)
			_, _ = io.WriteString(w, `{"error":{"message":"prompt not supported"}}`)
			return
		}
		_, _ = io.WriteString(w, `{"text":" cari jaket denim "}`)
	}))
	defer server.Close()
	stt := &Groq{APIKey: "k", BaseURL: server.URL}
	text, err := stt.Transcribe(context.Background(), []byte("audio"), "rekaman.webm", "audio/webm")
	if err != nil {
		t.Fatal(err)
	}
	if text != "cari jaket denim" || len(attempts) != 2 {
		t.Fatalf("text=%q attempts=%d", text, len(attempts))
	}
	if attempts[0]["model"][0] != "whisper-large-v3-turbo" || attempts[0]["language"][0] != "id" {
		t.Fatalf("first attempt = %v", attempts[0])
	}
	if attempts[0]["temperature"][0] != "0" {
		t.Fatalf("temperature = %v, want 0", attempts[0]["temperature"])
	}
}

func TestNormalizeTranscript(t *testing.T) {
	cases := map[string]string{
		"virti, tambahkan jaket":       "Virty, tambahkan jaket",
		"Firti tolong log out":         "Virty tolong logout",
		"buka profil virtuali":         "buka profil Virtualy",
		"cari kemeja di bogor":         "cari kemeja di bogor",
		"aktivitas vitriolina tetap":   "aktivitas vitriolina tetap",
	}
	for in, want := range cases {
		if got := normalizeTranscript(in); got != want {
			t.Errorf("normalize(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestStrangerCreatesStoreViaAgent(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_store", `{"name":"Butik Baru","address":"Jl. Melati No. 1, Bandung"}`),
		say("Tokomu sudah jadi!"),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	lat, lng := -6.9, 107.6
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{
		Message: "buatkan saya toko",
		Context: ChatContext{ActiveView: "dashboard", UserLat: &lat, UserLng: &lng},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !contains(model.offered[0], "create_store") {
		t.Fatalf("stranger not offered create_store: %v", model.offered[0])
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "STORE_CREATED" || response.UIActions[0].StoreName != "Butik Baru" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if len(response.Cards.Stores) != 1 || response.Cards.Stores[0].Name != "Butik Baru" {
		t.Fatalf("cards = %+v", response.Cards)
	}
	created := response.UIActions[0].StoreID
	if data.owners[created] != strangerID {
		t.Fatalf("store owner = %q, want stranger", data.owners[created])
	}
}

func TestCreateStoreNeedsLocation(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_store", `{"name":"Butik Baru","address":"Jl. Melati No. 1"}`),
		say("Nyalakan lokasi dulu ya."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "buatkan toko"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_LOCATION" {
		t.Fatalf("create without location = %v, want MISSING_LOCATION", got)
	}
}

func TestAddToCartValidatesStoreSizeAndStock(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("add_to_cart", `{"product_id":"`+myShirt+`"}`),
		call("add_to_cart", `{"product_id":"`+myShirt+`","size":"L","quantity":2}`),
		call("add_to_cart", `{"product_id":"`+theirShirt+`","size":"M"}`),
		say("Selesai."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "masukkan kemeja linen ke keranjang",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_SIZE" {
		t.Fatalf("no size = %v, want MISSING_SIZE", got)
	}
	// Produk toko lain tetap boleh masuk keranjang: aksi membawa store_id toko
	// asalnya, dan frontend mengantar pengguna ke sana sebelum mengeksekusi.
	if got := resultField(t, model.results[2], "error"); got != nil {
		t.Fatalf("other store product error = %v, want success", got)
	}
	if got := resultField(t, model.results[2], "status"); got != "added_to_cart" {
		t.Fatalf("other store status = %v, want added_to_cart", got)
	}
	if len(response.UIActions) != 2 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	action := response.UIActions[0]
	if action.Type != "ADD_TO_CART" || action.ProductID != myShirt || action.Size != "L" || action.Quantity != 2 {
		t.Fatalf("action = %+v", action)
	}
	if other := response.UIActions[1]; other.StoreID != theirStore || other.ProductID != theirShirt || other.Size != "M" {
		t.Fatalf("other store action = %+v", other)
	}
}

func TestStoreActionsRequireActiveStore(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("exit_store", `{}`),
		call("open_cart", `{}`),
		call("walk_to", `{"destination":"cashier"}`),
		say("Masuk ke tokonya dulu."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "keluar toko"}); err != nil {
		t.Fatal(err)
	}
	for _, raw := range model.results {
		if got := resultField(t, raw, "error"); got != "NOT_IN_STORE" {
			t.Fatalf("outside store = %v, want NOT_IN_STORE", got)
		}
	}
}

func TestExitAndTryOnInsideStore(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("try_on_product", `{"product_id":"`+myJacket+`"}`),
		call("exit_store", `{}`),
		say("Sudah dicoba, sekarang kembali ke peta."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "coba jaket denim lalu keluar",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 2 || response.UIActions[0].Type != "TRY_ON" || response.UIActions[0].ProductID != myJacket || response.UIActions[1].Type != "EXIT_STORE" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
}

func TestWalkToNavigatesAvatar(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("walk_to", `{"destination":"rack","category":"jaket"}`),
		call("walk_to", `{"destination":"cashier"}`),
		call("walk_to", `{"destination":"rack"}`),
		call("walk_to", `{"destination":"teleport"}`),
		say("Sudah kuantar."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "antar aku ke rak jaket lalu ke kasir",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[2], "error"); got != "MISSING_CATEGORY" {
		t.Fatalf("rack without category = %v, want MISSING_CATEGORY", got)
	}
	if got := resultField(t, model.results[3], "error"); got != "INVALID_DESTINATION" {
		t.Fatalf("unknown destination = %v, want INVALID_DESTINATION", got)
	}
	if len(response.UIActions) != 2 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	rack, cashier := response.UIActions[0], response.UIActions[1]
	if rack.Type != "WALK_TO" || rack.Destination != "rack" || rack.FocusCategory != "jaket" || rack.StoreID != myStore {
		t.Fatalf("rack action = %+v", rack)
	}
	if cashier.Type != "WALK_TO" || cashier.Destination != "cashier" {
		t.Fatalf("cashier action = %+v", cashier)
	}
}

func TestApplyStoreFiltersCarriesRegion(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("apply_store_filters", `{"region":"Kota Bogor"}`),
		call("apply_store_filters", `{"query":"denim","min_rating":4,"sort_by":"rating_desc"}`),
		say("Sudah difilter."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "alihkan peta ke kota bogor"})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 2 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	region, filters := response.UIActions[0], response.UIActions[1]
	if region.Type != "APPLY_STORE_FILTERS" || region.Region != "Kota Bogor" || region.Query != "" {
		t.Fatalf("region action = %+v", region)
	}
	if filters.Query != "denim" || filters.Region != "" || filters.MinRating == nil || *filters.MinRating != 4 || filters.SortBy != "rating_desc" {
		t.Fatalf("filters action = %+v", filters)
	}
}

func TestSearchStoresAnswersRegionQuestion(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("search_stores", `{"region":"Bogor"}`),
		say("Di Bogor ada Toko Fajar dengan rating 4,8."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "ada toko apa saja di bogor?"})
	if err != nil {
		t.Fatal(err)
	}
	if data.lastStoreFilter.Region != "Bogor" {
		t.Fatalf("region filter = %q, want Bogor", data.lastStoreFilter.Region)
	}
	if got := resultField(t, model.results[0], "count"); got != float64(1) {
		t.Fatalf("count = %v, want 1", got)
	}
	if len(response.Cards.Stores) != 1 || response.Cards.Stores[0].Name != "Toko Fajar" {
		t.Fatalf("store cards = %+v", response.Cards.Stores)
	}
	// Pertanyaan informasi tidak boleh menyetel filter peta.
	if len(response.UIActions) != 0 {
		t.Fatalf("ui actions = %+v, want none", response.UIActions)
	}
}

func TestOpenPageNavigates(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("open_page", `{"page":"orders"}`),
		call("open_page", `{"page":"profile"}`),
		call("open_page", `{"page":"toko"}`),
		say("Sudah kubuka."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "buka pesanan saya"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[2], "error"); got != "INVALID_PAGE" {
		t.Fatalf("unknown page = %v, want INVALID_PAGE", got)
	}
	if len(response.UIActions) != 2 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if response.UIActions[0].Type != "OPEN_PAGE" || response.UIActions[0].Page != "orders" {
		t.Fatalf("orders action = %+v", response.UIActions[0])
	}
	if response.UIActions[1].Type != "OPEN_PAGE" || response.UIActions[1].Page != "profile" {
		t.Fatalf("profile action = %+v", response.UIActions[1])
	}
}

func TestTryOnRoomActions(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("remove_garment", `{"slot":"top"}`),
		call("remove_garment", `{}`),
		call("remove_garment", `{"slot":"sayap"}`),
		call("exit_tryon", `{}`),
		say("Sudah dilepas."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "lepas jaketnya lalu kembali ke toko",
		Context: ChatContext{ActiveView: "tryon", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[2], "error"); got != "INVALID_SLOT" {
		t.Fatalf("unknown slot = %v, want INVALID_SLOT", got)
	}
	if len(response.UIActions) != 3 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	top, all, exit := response.UIActions[0], response.UIActions[1], response.UIActions[2]
	if top.Type != "REMOVE_GARMENT" || top.Slot != "top" || top.StoreID != myStore {
		t.Fatalf("top action = %+v", top)
	}
	if all.Type != "REMOVE_GARMENT" || all.Slot != "" || all.ProductID != "" {
		t.Fatalf("remove-all action = %+v", all)
	}
	if exit.Type != "EXIT_TRYON" || exit.StoreID != myStore {
		t.Fatalf("exit action = %+v", exit)
	}
}

func TestRemoveGarmentRequiresTryOn(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("remove_garment", `{"slot":"top"}`),
		say("Masuk ke ruang coba dulu."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "lepas bajunya",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "NOT_IN_TRYON" {
		t.Fatalf("outside tryon = %v, want NOT_IN_TRYON", got)
	}
}

func TestLogoutEmitsAction(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("logout", `{}`),
		say("Sesi sudah ditutup."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{
		Message: "saya mau logout",
		Context: ChatContext{ActiveView: "profile"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "LOGOUT" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
}

func TestCreateStoreLimitedToOnePerUser(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_store", `{"name":"Toko Kedua","address":"Jl. Baru No. 1, Bandung"}`),
		say("Kamu sudah punya satu toko."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	lat, lng := -6.9, 107.6
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "buatkan toko lagi",
		Context: ChatContext{ActiveView: "dashboard", UserLat: &lat, UserLng: &lng},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "STORE_LIMIT" {
		t.Fatalf("second store = %v, want STORE_LIMIT", got)
	}
}

// "Buka toko saya" tidak menyebut nama toko: tool wajib membuka toko milik
// pengguna sendiri, bukan meminta nama toko atau membuat toko baru.
func TestVisitStoreDefaultsToOwnStore(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("visit_store", `{}`),
		say("Membuka toko Butik Senja."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "saya ingin buka toko saya",
		Context: ChatContext{ActiveView: "dashboard"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "VISIT_STORE" || response.UIActions[0].StoreID != myStore {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
}

func TestVisitStoreWithoutOwnStoreReturnsNoStore(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("visit_store", `{}`),
		say("Kamu belum punya toko."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "buka toko saya"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "NO_STORE" {
		t.Fatalf("no store = %v, want NO_STORE", got)
	}
}

func TestCreateStoreGeocodesAddress(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("create_store", `{"name":"Butik Geocode","address":"Jl. Merdeka No. 5, Bandung"}`),
		say("Tokomu sudah jadi dari alamat!"),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data,
		Geocode: func(_ context.Context, address string) (float64, float64, error) {
			if !strings.Contains(address, "Bandung") {
				return 0, 0, errors.New("alamat tidak dikenal")
			}
			return -6.9, 107.6, nil
		},
	}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "buatkan toko dari alamat"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "geocoded"); got != true {
		t.Fatalf("geocoded = %v, want true", got)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "STORE_CREATED" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
}

func TestUpdateStoreProfileAndTheme(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("update_store", `{"name":"Butik Senja Baru"}`),
		call("update_store_theme", `{"preset":"sport","tagline":"Gaya baru"}`),
		call("update_store_theme", `{"preset":"disko"}`),
		say("Toko sudah diperbarui."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "ubah nama dan tema tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	store := data.storeData[myStore]
	if store.Name != "Butik Senja Baru" {
		t.Fatalf("store name = %q", store.Name)
	}
	if store.Theme == nil || store.Theme.Preset != "sport" || store.Theme.Tagline != "Gaya baru" || store.Theme.WallColor != "#EEF1F5" {
		t.Fatalf("theme = %+v", store.Theme)
	}
	if got := resultField(t, model.results[2], "error"); got != "INVALID_PRESET" {
		t.Fatalf("bad preset = %v, want INVALID_PRESET", got)
	}
	if len(response.UIActions) != 2 || response.UIActions[0].Type != "STORE_UPDATED" || response.UIActions[1].Type != "STORE_UPDATED" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
}

func TestDeleteStoreNeedsConfirmation(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("delete_store", `{"mode":"deactivate"}`),
		say("Tekan tombol konfirmasi untuk menonaktifkan tokomu."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "nonaktifkan tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.Kind != "store" || response.ConfirmDelete.StoreID != myStore {
		t.Fatalf("confirm_delete = %+v", response.ConfirmDelete)
	}
	if _, ok := data.owners[myStore]; !ok {
		t.Fatal("store deleted without confirmation")
	}
	// Orang lain tidak bisa memakai tombol konfirmasi itu.
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{ConfirmDeleteStore: myStore}); err != nil {
		t.Fatal(err)
	}
	if _, ok := data.owners[myStore]; !ok {
		t.Fatal("stranger confirmed a store delete")
	}
	confirmed, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteStore: myStore})
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := data.owners[myStore]; ok {
		t.Fatal("store still active after confirmation")
	}
	if len(confirmed.UIActions) != 1 || confirmed.UIActions[0].Type != "STORE_DELETED" || !contains(confirmed.ExecutedTools, "delete_store") {
		t.Fatalf("confirmed delete = %+v", confirmed)
	}
}

func TestBulkDeleteByNameNeedsConfirmation(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("bulk_delete_my_products", `{}`),
		call("bulk_delete_my_products", `{"filter_keyword":"kemeja"}`),
		say("Tekan tombol konfirmasi untuk menghapus produk yang cocok."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus semua kemeja di tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_FILTER" {
		t.Fatalf("no filter = %v, want MISSING_FILTER", got)
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.Kind != "products" || len(response.ConfirmDelete.Products) != 1 || response.ConfirmDelete.Products[0].ProductID != myShirt {
		t.Fatalf("confirm_delete = %+v", response.ConfirmDelete)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("products deleted without confirmation")
	}
	// Konfirmasi massal: produk toko lain ikut dilewati, bukan menggagalkan semua.
	confirmed, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteIDs: []string{myShirt, theirShirt}})
	if err != nil {
		t.Fatal(err)
	}
	if len(data.products[myStore]) != 1 || len(data.products[theirStore]) != 1 {
		t.Fatalf("after confirm: mine=%d theirs=%d", len(data.products[myStore]), len(data.products[theirStore]))
	}
	if !strings.Contains(confirmed.Reply, "1 produk") || !contains(confirmed.ExecutedTools, "bulk_delete_my_products") {
		t.Fatalf("confirmed reply = %q tools = %v", confirmed.Reply, confirmed.ExecutedTools)
	}
}

func TestSalesAndOrdersTools(t *testing.T) {
	data := newFakeStore()
	ownerModel := &scriptedModel{steps: []func([]Message) Message{
		call("get_sales_summary", `{"period":"7d"}`),
		call("get_store_orders", `{}`),
		say("Ini ringkasan penjualanmu."),
	}}
	agent := &Agent{Model: ownerModel, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "berapa omzetku minggu ini?"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, ownerModel.results[0], "revenue"); got != float64(450000) {
		t.Fatalf("revenue = %v", got)
	}
	if got := resultField(t, ownerModel.results[0], "period"); got != "7d" {
		t.Fatalf("period = %v", got)
	}
	if got := resultField(t, ownerModel.results[1], "count"); got != float64(1) {
		t.Fatalf("store orders count = %v", got)
	}

	buyerModel := &scriptedModel{steps: []func([]Message) Message{
		call("get_my_orders", `{}`),
		call("get_sales_summary", `{}`),
		say("Ini pesananmu."),
	}}
	agent = &Agent{Model: buyerModel, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "lihat pesananku"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, buyerModel.results[0], "count"); got != float64(1) {
		t.Fatalf("buyer orders count = %v", got)
	}
	// get_sales_summary tool tulis: non-pemilik ditolak di dispatch.
	if got := resultField(t, buyerModel.results[1], "error"); got != "FORBIDDEN_NOT_OWNER" {
		t.Fatalf("sales without store = %v, want FORBIDDEN_NOT_OWNER", got)
	}
}

func TestCartMutations(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("update_cart_item", `{"product_id":"`+myShirt+`","size":"L","quantity":3}`),
		call("remove_from_cart", `{"product_id":"`+myJacket+`"}`),
		call("clear_cart", `{}`),
		say("Keranjang sudah diatur."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "ubah jumlah kemeja jadi 3, hapus jaket, lalu kosongkan",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 3 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	update, remove, clear := response.UIActions[0], response.UIActions[1], response.UIActions[2]
	if update.Type != "UPDATE_CART" || update.ProductID != myShirt || update.Size != "L" || update.Quantity != 3 {
		t.Fatalf("update action = %+v", update)
	}
	if remove.Type != "REMOVE_FROM_CART" || remove.ProductID != myJacket {
		t.Fatalf("remove action = %+v", remove)
	}
	if clear.Type != "CLEAR_CART" || clear.StoreID != myStore {
		t.Fatalf("clear action = %+v", clear)
	}

	// Di luar toko, mutasi keranjang ditolak.
	outside := &scriptedModel{steps: []func([]Message) Message{
		call("update_cart_item", `{"product_id":"`+myShirt+`","quantity":2}`),
		say("Masuk ke tokonya dulu."),
	}}
	agent = &Agent{Model: outside, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "ubah keranjang"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, outside.results[0], "error"); got != "NOT_IN_STORE" {
		t.Fatalf("outside store = %v, want NOT_IN_STORE", got)
	}
}

func TestMapToolsOnDashboard(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("locate_me", `{}`),
		call("set_map_view", `{"latitude":-6.9,"longitude":107.6,"zoom":12,"pitch":30}`),
		say("Peta sudah digerakkan."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), strangerID, ChatRequest{
		Message: "di mana aku? lalu zoom ke koordinat itu",
		Context: ChatContext{ActiveView: "dashboard"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 2 || response.UIActions[0].Type != "LOCATE_ME" {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	view := response.UIActions[1]
	if view.Type != "SET_MAP_VIEW" || view.Zoom == nil || *view.Zoom != 12 || view.Pitch == nil || *view.Pitch != 30 {
		t.Fatalf("map view action = %+v", view)
	}

	// locate_me hanya ada di Dashboard.
	inStore := &scriptedModel{steps: []func([]Message) Message{
		call("locate_me", `{}`),
		say("Buka Dashboard dulu."),
	}}
	agent = &Agent{Model: inStore, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{
		Message: "lokasi saya",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: theirStore},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, inStore.results[0], "error"); got != "NOT_ON_DASHBOARD" {
		t.Fatalf("locate outside dashboard = %v, want NOT_ON_DASHBOARD", got)
	}
}

func TestTryOnCameraAndPhotoTools(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("camera", `{"operation":"flip"}`),
		call("take_hd_photo", `{}`),
		call("download_photo", `{}`),
		call("camera", `{"operation":"zoom"}`),
		say("Kamera dan foto sudah diurus."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "balik kamera, foto HD, lalu unduh",
		Context: ChatContext{ActiveView: "tryon", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[3], "error"); got != "INVALID_OPERATION" {
		t.Fatalf("bad camera op = %v, want INVALID_OPERATION", got)
	}
	if len(response.UIActions) != 3 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if response.UIActions[0].Type != "CAMERA" || response.UIActions[0].CameraOp != "flip" ||
		response.UIActions[1].Type != "TAKE_HD_PHOTO" || response.UIActions[2].Type != "DOWNLOAD_PHOTO" {
		t.Fatalf("actions = %+v", response.UIActions)
	}

	// Aksi ruang coba ditolak bila pengguna masih di toko.
	inStore := &scriptedModel{steps: []func([]Message) Message{
		call("take_hd_photo", `{}`),
		say("Masuk ke ruang coba dulu."),
	}}
	agent = &Agent{Model: inStore, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "foto HD",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, inStore.results[0], "error"); got != "NOT_IN_TRYON" {
		t.Fatalf("hd outside tryon = %v, want NOT_IN_TRYON", got)
	}
}

// fakeVouchers mengimplementasikan VoucherService untuk test.
type fakeVouchers struct {
	ownerID  string
	redeemed bool
}

func (f *fakeVouchers) Verify(_ context.Context, ownerID, code string) (VoucherInfo, error) {
	if strings.TrimSpace(code) == "" {
		return VoucherInfo{}, failure("MISSING_VOUCHER_CODE", "Sebutkan kode vouchernya.")
	}
	if ownerID != f.ownerID {
		return VoucherInfo{}, failure("FORBIDDEN_NOT_OWNER", "Voucher ini bukan untuk tokomu.")
	}
	status := "active"
	if f.redeemed {
		status = "redeemed"
	}
	return VoucherInfo{Code: code, Status: status, CanRedeem: !f.redeemed, Total: 150000}, nil
}

func (f *fakeVouchers) Redeem(ctx context.Context, ownerID, code string) (VoucherInfo, error) {
	info, err := f.Verify(ctx, ownerID, code)
	if err != nil {
		return VoucherInfo{}, err
	}
	if f.redeemed {
		return VoucherInfo{}, failure("VOUCHER_ALREADY_REDEEMED", "Voucher ini sudah ditukarkan sebelumnya.")
	}
	f.redeemed = true
	info.Status, info.CanRedeem = "redeemed", false
	return info, nil
}

func TestVoucherVerifyAndRedeem(t *testing.T) {
	data := newFakeStore()
	vouchers := &fakeVouchers{ownerID: ownerID}
	model := &scriptedModel{steps: []func([]Message) Message{
		call("verify_voucher", `{"code":"VRT-AB12-CD34"}`),
		call("redeem_voucher", `{"code":"VRT-AB12-CD34"}`),
		say("Silakan tekan tombol konfirmasi untuk menukar voucher."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data, Vouchers: vouchers}
	resp, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "periksa lalu tukar voucher ini"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "can_redeem"); got != true {
		t.Fatalf("verify can_redeem = %v, want true", got)
	}
	// redeem_voucher tidak langsung menukar: hanya meminta konfirmasi.
	if got := resultField(t, model.results[1], "status"); got != "awaiting_user_confirmation" {
		t.Fatalf("redeem status = %v, want awaiting_user_confirmation", got)
	}
	if vouchers.redeemed {
		t.Fatal("voucher tertukar tanpa konfirmasi pengguna")
	}
	if resp.ConfirmRedeem == nil || resp.ConfirmRedeem.Code != "VRT-AB12-CD34" {
		t.Fatalf("confirm_redeem = %+v, want code VRT-AB12-CD34", resp.ConfirmRedeem)
	}

	// Penukaran terjadi hanya lewat tombol konfirmasi (tanpa model).
	confirmed, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmRedeemCode: "VRT-AB12-CD34"})
	if err != nil {
		t.Fatal(err)
	}
	if !vouchers.redeemed {
		t.Fatal("konfirmasi tidak menukar voucher")
	}
	if !strings.Contains(confirmed.Reply, "sudah ditukar") {
		t.Fatalf("confirm reply = %q", confirmed.Reply)
	}
	// Konfirmasi kedua ditolak: voucher sekali pakai.
	again, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmRedeemCode: "VRT-AB12-CD34"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(again.Reply, "sudah ditukarkan") {
		t.Fatalf("second confirm reply = %q", again.Reply)
	}
	// Tool redeem pada voucher yang sudah tertukar menolak sebelum konfirmasi.
	redeemedModel := &scriptedModel{steps: []func([]Message) Message{
		call("redeem_voucher", `{"code":"VRT-AB12-CD34"}`),
		say("Voucher itu sudah ditukar sebelumnya."),
	}}
	agent = &Agent{Model: redeemedModel, Data: data, Products: data, Stores: data, Vouchers: vouchers}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "tukar lagi voucher tadi"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, redeemedModel.results[0], "error"); got != "VOUCHER_NOT_REDEEMABLE" {
		t.Fatalf("redeem used voucher = %v, want VOUCHER_NOT_REDEEMABLE", got)
	}

	// Tanpa toko, tool voucher ditolak di dispatch (termasuk tool tulis).
	stranger := &scriptedModel{steps: []func([]Message) Message{
		call("verify_voucher", `{"code":"VRT-AB12-CD34"}`),
		say("Kamu belum punya toko."),
	}}
	agent = &Agent{Model: stranger, Data: data, Products: data, Stores: data, Vouchers: vouchers}
	if _, err := agent.Run(context.Background(), strangerID, ChatRequest{Message: "periksa voucher"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, stranger.results[0], "error"); got != "FORBIDDEN_NOT_OWNER" {
		t.Fatalf("stranger voucher = %v, want FORBIDDEN_NOT_OWNER", got)
	}

	// Fitur voucher mati bila layanan tidak dipasang (MIDTRANS_SERVER_KEY kosong).
	off := &scriptedModel{steps: []func([]Message) Message{
		call("verify_voucher", `{"code":"VRT-AB12-CD34"}`),
		say("Fitur voucher belum aktif."),
	}}
	agent = &Agent{Model: off, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "periksa voucher"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, off.results[0], "error"); got != "VOUCHERS_UNAVAILABLE" {
		t.Fatalf("vouchers off = %v, want VOUCHERS_UNAVAILABLE", got)
	}
}

func TestRestoreStoreAfterDelete(t *testing.T) {
	data := newFakeStore()
	agent := &Agent{Model: &scriptedModel{}, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteStore: myStore}); err != nil {
		t.Fatal(err)
	}
	if _, ok := data.owners[myStore]; ok {
		t.Fatal("store still active after confirmed delete")
	}
	model := &scriptedModel{steps: []func([]Message) Message{
		call("restore_store", `{}`),
		say("Tokomu aktif lagi!"),
	}}
	agent = &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "aktifkan lagi tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if data.owners[myStore] != ownerID || data.names[myStore] != "Butik Senja" {
		t.Fatalf("store not restored: owners=%v", data.owners)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "STORE_CREATED" || response.UIActions[0].StoreID != myStore {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	// Tidak ada toko nonaktif lain milik pengguna ini: panggilan kedua gagal sopan.
	again := &scriptedModel{steps: []func([]Message) Message{
		call("restore_store", `{}`),
		say("Tidak ada toko nonaktif."),
	}}
	agent = &Agent{Model: again, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "pulihkan lagi"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, again.results[0], "error"); got != "NO_INACTIVE_STORE" {
		t.Fatalf("second restore = %v, want NO_INACTIVE_STORE", got)
	}
}

func TestDeleteStoreModesAwaitConfirmation(t *testing.T) {
	data := newFakeStore()

	// Tanpa mode: tool menolak dan TIDAK menyiapkan konfirmasi apa pun, jadi
	// model wajib bertanya dulu (nonaktifkan vs hapus permanen).
	model := &scriptedModel{steps: []func([]Message) Message{
		call("delete_store", `{}`),
		say("Mau kunonaktifkan atau kuhapus permanen?"),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_MODE" {
		t.Fatalf("missing mode = %v, want MISSING_MODE", got)
	}
	if response.ConfirmDelete != nil {
		t.Fatalf("pending = %+v, want nil when mode is missing", response.ConfirmDelete)
	}
	if data.owners[myStore] != ownerID {
		t.Fatal("store changed without mode choice")
	}

	// mode deactivate: pending kind "store", toko belum berubah.
	model = &scriptedModel{steps: []func([]Message) Message{
		call("delete_store", `{"mode":"deactivate"}`),
		say("Yakin ingin menonaktifkan tokonya?"),
	}}
	agent = &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err = agent.Run(context.Background(), ownerID, ChatRequest{Message: "nonaktifkan tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.Kind != "store" {
		t.Fatalf("pending = %+v, want kind store", response.ConfirmDelete)
	}
	if data.owners[myStore] != ownerID {
		t.Fatal("store changed before user confirmation")
	}

	// mode permanent: pending kind "store_purge", toko masih utuh sampai dikonfirmasi.
	model = &scriptedModel{steps: []func([]Message) Message{
		call("delete_store", `{"mode":"permanent"}`),
		say("Ini tidak bisa dibatalkan. Lanjut?"),
	}}
	agent = &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err = agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus permanen tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.Kind != "store_purge" {
		t.Fatalf("pending = %+v, want kind store_purge", response.ConfirmDelete)
	}
	if data.owners[myStore] != ownerID || len(data.products[myStore]) == 0 {
		t.Fatal("store must stay intact until the user confirms")
	}

	// mode tak dikenal ditolak sebelum menyiapkan konfirmasi apa pun.
	model = &scriptedModel{steps: []func([]Message) Message{
		call("delete_store", `{"mode":"total"}`),
		say("Mode tidak dikenal."),
	}}
	agent = &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus tokoku"}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "INVALID_MODE" {
		t.Fatalf("invalid mode = %v, want INVALID_MODE", got)
	}
}

func TestConfirmPurgeStore(t *testing.T) {
	data := newFakeStore()
	agent := &Agent{Model: &scriptedModel{}, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmPurgeStore: myStore})
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := data.owners[myStore]; ok {
		t.Fatal("store still present after permanent delete")
	}
	if len(data.products[myStore]) != 0 {
		t.Fatalf("products left behind: %d", len(data.products[myStore]))
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "STORE_DELETED" || response.UIActions[0].StoreID != myStore {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	if data.owners[theirStore] != otherOwner {
		t.Fatal("other owner's store was removed")
	}
}

func TestPurgeStoreBlockedByOrders(t *testing.T) {
	data := newFakeStore()
	data.hasOrders[myStore] = true
	agent := &Agent{Model: &scriptedModel{}, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmPurgeStore: myStore})
	if err != nil {
		t.Fatal(err)
	}
	if data.owners[myStore] != ownerID || len(data.products[myStore]) == 0 {
		t.Fatal("store with orders must not be purged")
	}
	if !strings.Contains(response.Reply, "riwayat pesanan") {
		t.Fatalf("reply = %q, want an explanation about order history", response.Reply)
	}
}

func TestPurgeStoreRejectsOtherOwner(t *testing.T) {
	data := newFakeStore()
	agent := &Agent{Model: &scriptedModel{}, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmPurgeStore: theirStore})
	if err != nil {
		t.Fatal(err)
	}
	if data.owners[theirStore] != otherOwner {
		t.Fatal("other owner's store was purged")
	}
	if !strings.Contains(strings.ToLower(response.Reply), "milikmu") {
		t.Fatalf("reply = %q, want ownership refusal", response.Reply)
	}
}

func TestRestoreDeletedProducts(t *testing.T) {
	data := newFakeStore()
	agent := &Agent{Model: &scriptedModel{}, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{ConfirmDeleteID: myShirt}); err != nil {
		t.Fatal(err)
	}
	if len(data.products[myStore]) != 1 {
		t.Fatal("product not deleted")
	}
	model := &scriptedModel{steps: []func([]Message) Message{
		call("restore_product", `{}`),
		call("restore_product", `{"filter_keyword":"kemeja"}`),
		say("Kemeja Linen kembali ke rak."),
	}}
	agent = &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "kembalikan kemeja yang tadi dihapus"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "MISSING_FILTER" {
		t.Fatalf("no filter = %v, want MISSING_FILTER", got)
	}
	if got := resultField(t, model.results[1], "restored"); got != float64(1) {
		t.Fatalf("restored = %v, want 1", got)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatalf("products after restore = %d, want 2", len(data.products[myStore]))
	}
	if len(response.Cards.Products) != 1 || response.Cards.Products[0].ID != myShirt {
		t.Fatalf("cards = %+v", response.Cards.Products)
	}
}

func TestBulkDeleteAllProductsNeedsConfirmation(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("bulk_delete_my_products", `{"all_products":true}`),
		say("Tekan tombol konfirmasi untuk menghapus semua produk."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "hapus semua produk di tokoku"})
	if err != nil {
		t.Fatal(err)
	}
	if response.ConfirmDelete == nil || response.ConfirmDelete.Kind != "products" || len(response.ConfirmDelete.Products) != 2 {
		t.Fatalf("confirm_delete = %+v", response.ConfirmDelete)
	}
	if len(data.products[myStore]) != 2 {
		t.Fatal("products deleted without confirmation")
	}
}

func TestOpenPageOrderDetail(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("open_page", `{"page":"orders","order_code":"ord-20261201-a1b2c3"}`),
		call("open_page", `{"page":"profile","order_code":"ORD-20261201-A1B2C3"}`),
		call("open_page", `{"page":"orders","order_code":"VRT-AB12-CD34"}`),
		say("Halaman pesanan dibuka."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{Message: "buka detail pesananku"})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[1], "error"); got != "INVALID_ORDER_CODE" {
		t.Fatalf("order_code on profile = %v, want INVALID_ORDER_CODE", got)
	}
	if got := resultField(t, model.results[2], "error"); got != "INVALID_ORDER_CODE" {
		t.Fatalf("bad order code = %v, want INVALID_ORDER_CODE", got)
	}
	if len(response.UIActions) != 1 {
		t.Fatalf("ui actions = %+v", response.UIActions)
	}
	action := response.UIActions[0]
	if action.Type != "OPEN_PAGE" || action.Page != "orders" || action.OrderCode != "ORD-20261201-A1B2C3" {
		t.Fatalf("open page action = %+v", action)
	}
}

// fakeMemory mengimplementasikan Memory di memori untuk test.
type fakeMemory struct {
	turns   []ChatTurn
	saved   []ChatTurn
	cleared int
}

func (m *fakeMemory) LoadHistory(_ context.Context, _ string, limit int) ([]ChatTurn, error) {
	if len(m.turns) > limit {
		return m.turns[len(m.turns)-limit:], nil
	}
	return m.turns, nil
}

func (m *fakeMemory) SaveTurns(_ context.Context, _ string, turns []ChatTurn) error {
	m.saved = append(m.saved, turns...)
	m.turns = append(m.turns, turns...)
	return nil
}

func (m *fakeMemory) ClearHistory(_ context.Context, _ string) error {
	m.turns = nil
	m.cleared++
	return nil
}

func TestMemoryOverridesClientHistoryAndPersists(t *testing.T) {
	data := newFakeStore()
	memory := &fakeMemory{turns: []ChatTurn{
		{Role: "user", Text: "pesan lama dari perangkat lain"},
		{Role: "assistant", Text: "jawaban lama"},
	}}
	var seen []Message
	model := &scriptedModel{steps: []func([]Message) Message{
		func(history []Message) Message {
			seen = history
			return Message{Role: "assistant", Text: "halo lagi"}
		},
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data, Memory: memory}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "pesan baru",
		History: []ChatTurn{{Role: "user", Text: "riwayat klien yang basi"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	joined := ""
	for _, message := range seen {
		joined += message.Text + "\n"
	}
	if !strings.Contains(joined, "pesan lama dari perangkat lain") || strings.Contains(joined, "riwayat klien yang basi") {
		t.Fatalf("model history = %q, want server history", joined)
	}
	if len(memory.saved) != 2 || memory.saved[0].Text != "pesan baru" || memory.saved[1].Text != response.Reply {
		t.Fatalf("saved turns = %+v", memory.saved)
	}
}

// Audit #5: satu giliran chat tidak boleh menembus batas tulis per pengguna.
func TestWriteRateLimitBlocksExtraWrites(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		func([]Message) Message {
			return Message{Role: "assistant", ToolCalls: []ToolCall{
				{ID: "c1", Name: "create_product", Args: json.RawMessage(`{"name":"Kaos Satu","category_template":"kaos_pendek","price":100000,"sizes":["M"],"stock":3}`)},
				{ID: "c2", Name: "create_product", Args: json.RawMessage(`{"name":"Kaos Dua","category_template":"kaos_pendek","price":100000,"sizes":["M"],"stock":3}`)},
			}}
		},
		say("Selesai."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data, WriteLimiter: ratelimit.New(1, time.Minute)}
	photo := "https://example.supabase.co/storage/v1/object/public/product-photos/kaos.jpg"
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message:    "tambah dua kaos",
		Attachment: &Attachment{PrimaryColor: "#123456", SecondaryColor: "#0a1b2c", TextureMode: "plain", ImageURL: photo},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "ok"); got != true {
		t.Fatalf("first write = %v, want ok", got)
	}
	if got := resultField(t, model.results[1], "error"); got != "WRITE_RATE_LIMITED" {
		t.Fatalf("second write = %v, want WRITE_RATE_LIMITED", got)
	}
	if len(data.products[myStore]) != 3 {
		t.Fatalf("products = %d, want 3 (hanya satu tulis baru)", len(data.products[myStore]))
	}
}

// Audit #6: foto terlampir tidak dilepas bila perubahan produk gagal.
func TestUpdateProductKeepsAttachmentOnFailure(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("update_product", `{"product_id":"`+myJacket+`","use_attached_photo":true,"price":-5}`),
		say("Harga tidak valid."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	photo := "https://example.supabase.co/storage/v1/object/public/product-photos/baru.jpg"
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message:    "ganti foto jaket",
		Attachment: &Attachment{PrimaryColor: "#123456", SecondaryColor: "#0a1b2c", TextureMode: "plain", ImageURL: photo},
	})
	if err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "INVALID_INPUT" {
		t.Fatalf("invalid update = %v, want INVALID_INPUT", got)
	}
	if response.AttachmentConsumed {
		t.Fatal("attachment consumed even though the update failed")
	}
}

// Audit #10: pengguna bisa menghapus riwayatnya sendiri lewat endpoint.
func TestClearHistoryEndpoint(t *testing.T) {
	memory := &fakeMemory{turns: []ChatTurn{{Role: "user", Text: "halo"}}}
	agent := &Agent{Memory: memory}
	mux := http.NewServeMux()
	Register(mux, Options{Agent: agent}, withUser)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/v1/virty/history", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("clear history = %d: %s", rec.Code, rec.Body.String())
	}
	if memory.cleared != 1 || len(memory.turns) != 0 {
		t.Fatalf("memory not cleared: %+v", memory)
	}
}

// Audit #8: hasil geocode yang masih segar diambil dari cache, bukan jaringan.
func TestGeocodeUsesFreshCache(t *testing.T) {
	key := "jalan cache uji no. 1, bandung"
	geocodeState.mu.Lock()
	geocodeState.cache[key] = geocodeEntry{lat: -6.9, lng: 107.6, expires: time.Now().Add(time.Hour)}
	geocodeState.mu.Unlock()
	defer func() {
		geocodeState.mu.Lock()
		delete(geocodeState.cache, key)
		geocodeState.mu.Unlock()
	}()
	lat, lng, err := GeocodeAddress(context.Background(), "Jalan Cache Uji No. 1, Bandung")
	if err != nil || lat != -6.9 || lng != 107.6 {
		t.Fatalf("cached geocode = (%v, %v, %v)", lat, lng, err)
	}
}

func TestUIControlTools(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		func([]Message) Message {
			return Message{Role: "assistant", ToolCalls: []ToolCall{
				{ID: "t1", Name: "set_theme", Args: json.RawMessage(`{"mode":"dark"}`)},
				{ID: "t2", Name: "control_audio", Args: json.RawMessage(`{"operation":"on"}`)},
				{ID: "t3", Name: "control_tour", Args: json.RawMessage(`{"operation":"start","target":"page"}`)},
				{ID: "t4", Name: "upload_tryon_photo", Args: json.RawMessage(`{}`)},
			}}
		},
		say("Tema malam, musik, panduan, dan unggah foto sudah diatur."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "ganti ke mode malam, nyalakan musik, mulai panduan, dan buka unggah foto coba",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 4 {
		t.Fatalf("ui_actions = %+v, want 4", response.UIActions)
	}
	if response.UIActions[0].Type != "SET_THEME" || response.UIActions[0].ThemeMode != "dark" {
		t.Fatalf("action[0] = %+v", response.UIActions[0])
	}
	if response.UIActions[1].Type != "CONTROL_AUDIO" || response.UIActions[1].AudioOp != "on" {
		t.Fatalf("action[1] = %+v", response.UIActions[1])
	}
	if response.UIActions[2].Type != "CONTROL_TOUR" || response.UIActions[2].TourOp != "start" || response.UIActions[2].TourTarget != "page" {
		t.Fatalf("action[2] = %+v", response.UIActions[2])
	}
	if response.UIActions[3].Type != "UPLOAD_TRYON_PHOTO" || response.UIActions[3].StoreID != myStore || response.UIActions[3].StoreName != "Butik Senja" {
		t.Fatalf("action[3] = %+v", response.UIActions[3])
	}
}

func TestUploadTryOnPhotoRequiresStoreOrTryOn(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("upload_tryon_photo", `{}`),
		say("Buka toko dulu ya."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	if _, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "unggah foto coba",
		Context: ChatContext{ActiveView: "dashboard"},
	}); err != nil {
		t.Fatal(err)
	}
	if got := resultField(t, model.results[0], "error"); got != "NOT_IN_STORE_OR_TRYON" {
		t.Fatalf("upload_tryon_photo on dashboard = %v, want NOT_IN_STORE_OR_TRYON", got)
	}
}

func TestVisitStoreSwitchesDirectlyFromAnotherStore(t *testing.T) {
	data := newFakeStore()
	model := &scriptedModel{steps: []func([]Message) Message{
		call("visit_store", `{"store_name":"Toko Fajar"}`),
		say("Memindahkanmu ke Toko Fajar."),
	}}
	agent := &Agent{Model: model, Data: data, Products: data, Stores: data}
	response, err := agent.Run(context.Background(), ownerID, ChatRequest{
		Message: "pindah ke Toko Fajar",
		Context: ChatContext{ActiveView: "store", ActiveStoreID: myStore},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(response.UIActions) != 1 || response.UIActions[0].Type != "VISIT_STORE" || response.UIActions[0].StoreID != theirStore {
		t.Fatalf("ui_actions = %+v, want VISIT_STORE to theirStore", response.UIActions)
	}
}
