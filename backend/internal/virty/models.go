// Package virty menjalankan agen Virty: percakapan dengan function calling
// ke database proyek, kendali UI (peta, toko 3D, keranjang, ruang coba), dan
// proxy speech-to-text Groq. Semua izin tulis diperiksa di sini
// berdasarkan pengguna JWT, bukan berdasarkan isi prompt.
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
	ImageURL        *string  `json:"image_url"`
	Stock           int      `json:"stock"`
}

// StoreFilter adalah parameter search_stores.
type StoreFilter struct {
	Query       string
	Region      string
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

// OrderLineSummary adalah satu baris pesanan untuk tool baca pesanan.
type OrderLineSummary struct {
	Name     string `json:"name"`
	Quantity int    `json:"quantity"`
	Size     string `json:"size,omitempty"`
}

// OrderSummary adalah ringkasan pesanan untuk get_my_orders/get_store_orders.
type OrderSummary struct {
	Code      string             `json:"code"`
	Status    string             `json:"status"`
	StoreName string             `json:"store_name"`
	Total     int64              `json:"total"`
	Items     []OrderLineSummary `json:"items"`
	CreatedAt string             `json:"created_at"`
	PaidAt    string             `json:"paid_at,omitempty"`
}

// Data adalah akses baca lintas toko untuk tool Virty.
type Data interface {
	SearchProducts(ctx context.Context, filter ProductFilter) ([]ProductHit, error)
	SearchStores(ctx context.Context, filter StoreFilter) ([]StoreHit, error)
	StoreDetail(ctx context.Context, storeID, storeName string) (StoreDetail, error)
	Summary(ctx context.Context, scope string, ownedStoreIDs []string) (map[string]any, error)
	OwnedStores(ctx context.Context, userID string) ([]StoreRef, error)
	// SalesSummary menghitung omzet dan transaksi toko milik pengguna.
	SalesSummary(ctx context.Context, storeIDs []string, period string) (map[string]any, error)
	// BuyerOrders memuat pesanan milik pengguna sendiri (pembeli).
	BuyerOrders(ctx context.Context, userID string, limit int) ([]OrderSummary, error)
	// StoreOrders memuat pesanan masuk sebuah toko (penjual).
	StoreOrders(ctx context.Context, storeID string, limit int) ([]OrderSummary, error)
}

// ErrNotFound berarti toko atau produk yang diminta tidak ada.
var ErrNotFound = errors.New("not found")

// Memory menyimpan riwayat percakapan per pengguna di server agar Virty ingat
// lintas sesi dan lintas perangkat (bukan hanya sessionStorage di satu tab).
// Nil = nonaktif; Virty lalu memakai riwayat yang dikirim frontend seperti biasa.
type Memory interface {
	// LoadHistory memuat giliran terbaru pengguna, terlama ke terbaru.
	LoadHistory(ctx context.Context, userID string, limit int) ([]ChatTurn, error)
	// SaveTurns menambahkan giliran baru dan memangkas riwayat lama pengguna.
	SaveTurns(ctx context.Context, userID string, turns []ChatTurn) error
	// ClearHistory menghapus seluruh riwayat pengguna (permintaan pengguna).
	ClearHistory(ctx context.Context, userID string) error
}

// ChatTurn adalah riwayat percakapan yang dikirim ulang oleh frontend.
type ChatTurn struct {
	Role string `json:"role"`
	Text string `json:"text"`
}

// CartItem adalah satu baris keranjang yang dilaporkan frontend tiap pesan.
type CartItem struct {
	ProductID string `json:"product_id"`
	Name      string `json:"name"`
	Size      string `json:"size"`
	Quantity  int    `json:"quantity"`
}

// WornGarment adalah pakaian yang sedang dipakai di ruang coba.
type WornGarment struct {
	Slot      string `json:"slot"`
	ProductID string `json:"product_id"`
	Name      string `json:"name"`
}

// StoreFiltersContext adalah filter Dashboard yang sedang aktif, agar Virty
// tahu apa yang sedang dilihat pengguna dan bisa mengubahnya dengan tepat.
type StoreFiltersContext struct {
	Query     string   `json:"query"`
	Region    string   `json:"region"`
	MinRating *float64 `json:"min_rating"`
	SortBy    string   `json:"sort_by"`
	Nearest   bool     `json:"nearest"`
}

// ChatContext menjelaskan layar yang sedang dibuka pengguna beserta isi
// keranjang, pakaian yang dipakai, tema tampilan, audio, dan filter yang aktif.
type ChatContext struct {
	ActiveView        string               `json:"active_view"`
	ActiveStoreID     string               `json:"active_store_id"`
	Theme             string               `json:"theme,omitempty"`
	AudioPlaying      *bool                `json:"audio_playing,omitempty"`
	UserLat           *float64             `json:"user_lat"`
	UserLng           *float64             `json:"user_lng"`
	Cart              []CartItem           `json:"cart"`
	Worn              []WornGarment        `json:"worn"`
	Filters           *StoreFiltersContext `json:"filters"`
	SelectedStoreID   string               `json:"selected_store_id"`
	SelectedProductID string               `json:"selected_product_id"`
}

// Attachment adalah hasil ekstraksi foto pakaian yang dilakukan di browser.
// ImageURL adalah foto asli produk (unggah Supabase Storage atau data URL);
// wajib ada untuk create_product dan disimpan sebagai foto produk.
type Attachment struct {
	PrimaryColor   string  `json:"primary_color"`
	SecondaryColor string  `json:"secondary_color"`
	TextureMode    string  `json:"texture_mode"`
	PatternTexture *string `json:"pattern_texture_url"`
	ColorName      string  `json:"color_name"`
	ImageURL       string  `json:"image_url"`
}

// ChatRequest adalah body POST /api/v1/virty/chat (dan /chat/stream).
type ChatRequest struct {
	Message            string      `json:"message"`
	History            []ChatTurn  `json:"history"`
	Context            ChatContext `json:"context"`
	Attachment         *Attachment `json:"attachment"`
	ConfirmDeleteID    string      `json:"confirm_delete_product_id"`
	ConfirmDeleteIDs   []string    `json:"confirm_delete_product_ids"`
	ConfirmDeleteStore string      `json:"confirm_delete_store_id"`
	// ConfirmPurgeStore menjalankan hapus PERMANEN (hard delete) toko setelah
	// pengguna menekan tombol konfirmasi; tanpa melibatkan model.
	ConfirmPurgeStore string `json:"confirm_purge_store_id"`
	// ConfirmRedeemCode menjalankan penukaran voucher setelah pengguna menekan
	// tombol konfirmasi (tanpa melibatkan model).
	ConfirmRedeemCode string `json:"confirm_redeem_code"`
}

// UIAction memerintahkan frontend melakukan sesuatu: memperbarui peta/rak 3D,
// berpindah halaman, menyetel filter, mengisi keranjang, menggerakkan avatar
// di dalam toko, atau melepas pakaian di ruang coba. Tipe yang dikenal:
// REFRESH_3D_STORE, STORE_CREATED, STORE_UPDATED, STORE_DELETED,
// SHOW_STORE_ON_MAP, VISIT_STORE, APPLY_STORE_FILTERS, FOCUS_PRODUCT,
// ADD_TO_CART, UPDATE_CART, REMOVE_FROM_CART, CLEAR_CART, TRY_ON, EXIT_STORE,
// OPEN_CART, WALK_TO, OPEN_PAGE, EXIT_TRYON, REMOVE_GARMENT, LOCATE_ME,
// SET_MAP_VIEW, TAKE_HD_PHOTO, DOWNLOAD_PHOTO, CAMERA, SET_THEME,
// CONTROL_AUDIO, CONTROL_TOUR, UPLOAD_TRYON_PHOTO, LOGOUT.
type UIAction struct {
	Type          string   `json:"type"`
	StoreID       string   `json:"storeId"`
	StoreName     string   `json:"storeName,omitempty"`
	FocusCategory string   `json:"focusCategory,omitempty"`
	// WALK_TO: tujuan avatar — "rack" (pakai FocusCategory), "cashier",
	// "fitting_room", atau "entrance".
	Destination string `json:"destination,omitempty"`
	// OPEN_PAGE: halaman tujuan — "dashboard", "orders", "voucher", "profile", "home".
	Page string `json:"page,omitempty"`
	// OPEN_PAGE: bila diisi bersama page="orders", buka detail pesanan dengan kode
	// ini (halaman /pesanan/{code}), bukan daftar pesanan.
	OrderCode string `json:"orderCode,omitempty"`
	// REMOVE_GARMENT: slot pakaian yang dilepas — "top", "bottom", "shoes";
	// kosong berarti lepas semua (atau hanya ProductID bila diisi).
	Slot string `json:"slot,omitempty"`
	Latitude      *float64 `json:"latitude,omitempty"`
	Longitude     *float64 `json:"longitude,omitempty"`
	ProductID     string   `json:"productId,omitempty"`
	ProductName   string   `json:"productName,omitempty"`
	Size          string   `json:"size,omitempty"`
	Quantity      int      `json:"quantity,omitempty"`
	// APPLY_STORE_FILTERS:
	Query     string   `json:"query,omitempty"`
	Region    string   `json:"region,omitempty"`
	MinRating *float64 `json:"minRating,omitempty"`
	SortBy    string   `json:"sortBy,omitempty"`
	Nearest   bool     `json:"nearest,omitempty"`
	Clear     bool     `json:"clear,omitempty"`
	// SET_MAP_VIEW: tingkat zoom dan kemiringan kamera peta.
	Zoom  *float64 `json:"zoom,omitempty"`
	Pitch *float64 `json:"pitch,omitempty"`
	// CAMERA: operasi kamera ruang coba — "on", "off", atau "flip".
	CameraOp string `json:"cameraOp,omitempty"`
	// SET_THEME: tema tampilan — "light", "dark", atau "toggle".
	ThemeMode string `json:"themeMode,omitempty"`
	// CONTROL_AUDIO: musik latar butik — "on", "off", atau "toggle".
	AudioOp string `json:"audioOp,omitempty"`
	// CONTROL_TOUR: panduan spotlight — operation "start", "stop", "next", "prev";
	// target "page" (bawaan) atau "virty".
	TourOp     string `json:"tourOp,omitempty"`
	TourTarget string `json:"tourTarget,omitempty"`
}

// PendingProduct adalah satu produk dalam konfirmasi hapus massal.
type PendingProduct struct {
	ProductID   string `json:"product_id"`
	ProductName string `json:"product_name"`
}

// PendingDelete meminta pengguna menekan tombol konfirmasi sebelum penghapusan.
// Kind: "product" (satu produk), "products" (hapus massal), "store" (nonaktifkan
// toko, bisa dipulihkan), "store_purge" (hapus toko PERMANEN, tidak bisa dibatalkan).
type PendingDelete struct {
	Kind        string           `json:"kind"`
	ProductID   string           `json:"product_id,omitempty"`
	ProductName string           `json:"product_name,omitempty"`
	StoreID     string           `json:"store_id"`
	StoreName   string           `json:"store_name,omitempty"`
	Products    []PendingProduct `json:"products,omitempty"`
}

// PendingRedeem meminta pengguna menekan tombol konfirmasi sebelum menukar
// voucher. Penukaran sekali pakai dan tidak bisa dibatalkan, jadi tidak pernah
// dieksekusi langsung oleh model — sama seperti penghapusan.
type PendingRedeem struct {
	Code      string             `json:"code"`
	OrderCode string             `json:"order_code,omitempty"`
	StoreName string             `json:"store_name,omitempty"`
	Total     int64              `json:"total"`
	Items     []OrderLineSummary `json:"items,omitempty"`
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
	// ConfirmRedeem meminta konfirmasi pengguna sebelum voucher ditukar.
	ConfirmRedeem *PendingRedeem `json:"confirm_redeem,omitempty"`
	// AttachmentConsumed berarti foto terlampir sudah dipakai (produk dibuat /
	// foto diganti), sehingga frontend boleh melepas lampirannya.
	AttachmentConsumed bool `json:"attachment_consumed,omitempty"`
}

// Message adalah satu giliran percakapan dalam format netral penyedia LLM.
type Message struct {
	Role        string // "user", "assistant", atau "tool"
	Text        string
	// ImageURL membuat pesan user multimodal: penyedia yang mendukung vision
	// (OpenAI) benar-benar melihat foto, bukan hanya metadata warnanya.
	ImageURL    string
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

// StreamingModel adalah Model yang bisa mengirim potongan teks saat dibuat,
// sehingga jawaban Virty tampil bertahap (SSE), bukan menunggu selesai.
type StreamingModel interface {
	GenerateStream(ctx context.Context, system string, history []Message, tools []Tool, onDelta func(text string)) (Message, error)
}

// StreamEvent adalah kejadian yang dikirim endpoint /virty/chat/stream.
// Type: "tool" (tool mulai dijalankan), "delta" (potongan teks jawaban),
// "done" (respons lengkap), "error".
type StreamEvent struct {
	Type     string        `json:"type"`
	Tool     string        `json:"tool,omitempty"`
	Text     string        `json:"text,omitempty"`
	Response *ChatResponse `json:"response,omitempty"`
	Code     string        `json:"code,omitempty"`
	Message  string        `json:"message,omitempty"`
}
