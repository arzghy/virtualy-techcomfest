// Package virty menjalankan asisten Virty: percakapan dengan function calling
// ke database proyek dan proxy speech-to-text ElevenLabs. Semua izin tulis
// diperiksa di sini berdasarkan pengguna JWT, bukan berdasarkan isi prompt.
package virty

import (
	"context"
	"encoding/json"
	"errors"
)

// Categories sama dengan GarmentCategoryId di frontend/src/store3d/catalog.ts.
var Categories = []string{
	"kaos_pendek", "kaos_panjang", "celana_panjang", "celana_pendek", "sepatu",
	"rok_panjang", "rok_pendek", "kemeja_pendek", "kemeja_panjang", "jaket",
}

var categoryLabels = map[string]string{
	"kaos_pendek":    "Kaos lengan pendek",
	"kaos_panjang":   "Kaos lengan panjang",
	"celana_panjang": "Celana panjang",
	"celana_pendek":  "Celana pendek",
	"sepatu":         "Sepatu",
	"rok_panjang":    "Rok panjang",
	"rok_pendek":     "Rok pendek",
	"kemeja_pendek":  "Kemeja lengan pendek",
	"kemeja_panjang": "Kemeja lengan panjang",
	"jaket":          "Jaket",
}

func categoryCode(id string) (int16, bool) {
	for index, category := range Categories {
		if category == id {
			return int16(index + 1), true
		}
	}
	return 0, false
}

func categoryID(code int16) string {
	if code < 1 || int(code) > len(Categories) {
		return ""
	}
	return Categories[code-1]
}

// ProductFilter adalah parameter search_products.
type ProductFilter struct {
	ID             string
	Query          string
	Category       string
	MinPrice       *float64
	MaxPrice       *float64
	OnlyDiscounted bool
	Size           string
	Color          string
	InStockOnly    bool
	StoreIDs       []string
	SortBy         string
	Limit          int
}

// ProductHit adalah produk beserta nama tokonya, bentuk kartu produk di chat.
type ProductHit struct {
	ID              string   `json:"id"`
	StoreID         string   `json:"store_id"`
	StoreName       string   `json:"store_name"`
	Name            string   `json:"name"`
	Category        string   `json:"category"`
	Price           float64  `json:"price"`
	DiscountPercent float64  `json:"discount_percent"`
	FinalPrice      int64    `json:"final_price"`
	Sizes           []string `json:"sizes"`
	ColorName       string   `json:"color_name"`
	PrimaryColor    string   `json:"primary_color"`
	Stock           int      `json:"stock"`
}

// StoreFilter adalah parameter search_stores.
type StoreFilter struct {
	Query       string
	MinRating   *float64
	HasCategory string
	NearLat     *float64
	NearLng     *float64
	RadiusKm    float64
	SortBy      string
	Limit       int
}

// StoreHit adalah ringkasan toko, bentuk kartu toko di chat.
type StoreHit struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	ImageURL     *string  `json:"image_url"`
	Address      string   `json:"address"`
	Latitude     float64  `json:"latitude"`
	Longitude    float64  `json:"longitude"`
	DistanceKm   *float64 `json:"distance_km,omitempty"`
	RatingAvg    float64  `json:"rating_avg"`
	RatingCount  int      `json:"rating_count"`
	ProductCount int      `json:"product_count"`
}

// ReviewSnippet adalah ulasan singkat untuk get_store_detail.
type ReviewSnippet struct {
	AuthorName string `json:"author_name"`
	Rating     int    `json:"rating"`
	Comment    string `json:"comment"`
	CreatedAt  string `json:"created_at"`
}

// StoreDetail adalah hasil get_store_detail.
type StoreDetail struct {
	Store      StoreHit        `json:"store"`
	Reviews    []ReviewSnippet `json:"recent_reviews"`
	Categories map[string]int  `json:"products_per_category"`
	Products   []ProductHit    `json:"products"`
}

// StoreRef adalah toko milik pengguna yang sedang login.
type StoreRef struct {
	ID   string `json:"id"`
	Name string `json:"name"`
}

// Data adalah akses baca lintas toko untuk tool Virty.
type Data interface {
	SearchProducts(ctx context.Context, filter ProductFilter) ([]ProductHit, error)
	SearchStores(ctx context.Context, filter StoreFilter) ([]StoreHit, error)
	StoreDetail(ctx context.Context, storeID, storeName string) (StoreDetail, error)
	Summary(ctx context.Context, scope string, ownedStoreIDs []string) (map[string]any, error)
	OwnedStores(ctx context.Context, userID string) ([]StoreRef, error)
}

// ErrNotFound berarti toko atau produk yang diminta tidak ada.
var ErrNotFound = errors.New("not found")

// ChatTurn adalah riwayat percakapan yang dikirim ulang oleh frontend.
type ChatTurn struct {
	Role string `json:"role"`
	Text string `json:"text"`
}

// ChatContext menjelaskan layar yang sedang dibuka pengguna.
type ChatContext struct {
	ActiveView    string   `json:"active_view"`
	ActiveStoreID string   `json:"active_store_id"`
	UserLat       *float64 `json:"user_lat"`
	UserLng       *float64 `json:"user_lng"`
}

// Attachment adalah hasil ekstraksi foto pakaian yang dilakukan di browser.
type Attachment struct {
	PrimaryColor   string  `json:"primary_color"`
	SecondaryColor string  `json:"secondary_color"`
	TextureMode    string  `json:"texture_mode"`
	PatternTexture *string `json:"pattern_texture_url"`
	ColorName      string  `json:"color_name"`
}

// ChatRequest adalah body POST /api/v1/virty/chat.
type ChatRequest struct {
	Message         string      `json:"message"`
	History         []ChatTurn  `json:"history"`
	Context         ChatContext `json:"context"`
	Attachment      *Attachment `json:"attachment"`
	ConfirmDeleteID string      `json:"confirm_delete_product_id"`
}

// UIAction memberi tahu frontend agar memperbarui peta atau rak 3D.
type UIAction struct {
	Type          string `json:"type"`
	StoreID       string `json:"storeId"`
	FocusCategory string `json:"focusCategory,omitempty"`
}

// PendingDelete meminta pengguna menekan tombol konfirmasi sebelum produk dihapus.
type PendingDelete struct {
	ProductID   string `json:"product_id"`
	ProductName string `json:"product_name"`
	StoreID     string `json:"store_id"`
}

// Cards adalah kartu produk dan toko yang ditampilkan di bawah jawaban.
type Cards struct {
	Products []ProductHit `json:"products"`
	Stores   []StoreHit   `json:"stores"`
}

// ChatResponse adalah respons POST /api/v1/virty/chat.
type ChatResponse struct {
	Reply         string         `json:"reply"`
	ExecutedTools []string       `json:"executed_tools"`
	Cards         Cards          `json:"cards"`
	UIActions     []UIAction     `json:"ui_actions"`
	ConfirmDelete *PendingDelete `json:"confirm_delete,omitempty"`
}

// Message adalah satu giliran percakapan dalam format netral penyedia LLM.
type Message struct {
	Role        string // "user", "assistant", atau "tool"
	Text        string
	ToolCalls   []ToolCall
	ToolResults []ToolResult
	// Raw menyimpan konten asli penyedia (misalnya thought signature Gemini)
	// agar bisa dikirim ulang apa adanya pada langkah berikutnya.
	Raw json.RawMessage
}

// ToolCall adalah permintaan model untuk menjalankan satu tool.
type ToolCall struct {
	ID   string
	Name string
	Args json.RawMessage
}

// ToolResult adalah hasil tool yang dikirim kembali ke model.
type ToolResult struct {
	CallID  string
	Name    string
	Content json.RawMessage
}

// Tool adalah deklarasi fungsi dengan parameter JSON Schema.
type Tool struct {
	Name        string
	Description string
	Parameters  map[string]any
}

// Model adalah penyedia LLM yang mendukung function calling.
type Model interface {
	Generate(ctx context.Context, system string, history []Message, tools []Tool) (Message, error)
}
