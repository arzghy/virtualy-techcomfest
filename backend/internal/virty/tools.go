package virty

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"strings"

	"virtualy/backend/internal/dashboard"
)

// ProductStore adalah operasi produk dari repository dashboard. Virty memakai
// repository yang sama dengan form produk sehingga validasinya identik.
type ProductStore interface {
	ListProducts(ctx context.Context, storeID string) ([]dashboard.Product, error)
	GetProduct(ctx context.Context, storeID, productID string) (dashboard.Product, error)
	CreateProduct(ctx context.Context, storeID string, input dashboard.ProductInput) (dashboard.Product, error)
	UpdateProduct(ctx context.Context, storeID, productID string, input dashboard.ProductInput) (dashboard.Product, error)
	DeleteProduct(ctx context.Context, storeID, productID string) error
}

const (
	maxSearchLimit  = 20
	maxBulkProducts = 100
	maxCardItems    = 6
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// Tool schema helpers -----------------------------------------------------------

func strParam(description string) map[string]any {
	return map[string]any{"type": "string", "description": description}
}

func numParam(description string) map[string]any {
	return map[string]any{"type": "number", "description": description}
}

func boolParam(description string) map[string]any {
	return map[string]any{"type": "boolean", "description": description}
}

func enumParam(description string, values ...string) map[string]any {
	return map[string]any{"type": "string", "description": description, "enum": values}
}

func object(properties map[string]any, required ...string) map[string]any {
	schema := map[string]any{"type": "object", "properties": properties}
	if len(required) > 0 {
		schema["required"] = required
	}
	return schema
}

func categoryParam(description string) map[string]any {
	return enumParam(description, Categories...)
}

func sizesParam() map[string]any {
	return map[string]any{
		"type":        "array",
		"description": `Daftar ukuran, misalnya ["M","L","XL"] atau ["40","41","42"].`,
		"items":       map[string]any{"type": "string"},
	}
}

// ReadTools tersedia untuk semua pengguna yang login.
func ReadTools() []Tool {
	return []Tool{
		{
			Name:        "search_products",
			Description: "Cari produk di semua toko Virtualy. Harga yang dibandingkan adalah harga setelah diskon (rupiah).",
			Parameters: object(map[string]any{
				"query":             strParam("Kata kunci nama produk atau warna."),
				"category_template": categoryParam("Salah satu dari 10 jenis pakaian."),
				"min_price":         numParam("Harga akhir minimal dalam rupiah."),
				"max_price":         numParam("Harga akhir maksimal dalam rupiah."),
				"only_discounted":   boolParam("Hanya produk yang sedang diskon."),
				"size":              strParam("Ukuran, misalnya L, XL, atau 42."),
				"color":             strParam("Nama warna, misalnya biru, hitam, krem."),
				"in_stock_only":     boolParam("Hanya produk yang stoknya ada. Bawaan true."),
				"store_id":          strParam("Batasi pada satu toko (UUID)."),
				"sort_by":           enumParam("Urutan hasil.", "cheapest", "expensive", "highest_discount", "newest"),
				"limit":             numParam("Jumlah hasil, bawaan 10, maksimal 20."),
			}),
		},
		{
			Name:        "search_stores",
			Description: "Cari toko UMKM, termasuk toko terdekat dari sebuah titik (radius dalam km).",
			Parameters: object(map[string]any{
				"query":        strParam("Nama toko, kota, atau alamat."),
				"min_rating":   numParam("Rating minimal 1 sampai 5."),
				"has_category": categoryParam("Hanya toko yang menjual jenis pakaian ini."),
				"near_lat":     numParam("Lintang titik pusat. Pakai lokasi pengguna dari konteks bila diminta toko terdekat."),
				"near_lng":     numParam("Bujur titik pusat."),
				"radius_km":    numParam("Radius pencarian dalam km, bawaan 10, maksimal 100."),
				"sort_by":      enumParam("Urutan hasil.", "highest_rating", "most_reviews", "nearest", "newest"),
			}),
		},
		{
			Name:        "get_store_detail",
			Description: "Ambil profil lengkap satu toko: rating, ulasan terbaru, dan produknya per kategori.",
			Parameters: object(map[string]any{
				"store_id":   strParam("UUID toko."),
				"store_name": strParam("Nama toko bila UUID tidak diketahui."),
			}),
		},
		{
			Name:        "get_product_detail",
			Description: "Ambil detail lengkap satu produk beserta tokonya.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk."),
			}, "product_id"),
		},
		{
			Name:        "get_project_database_summary",
			Description: "Statistik ringkas database Virtualy. low_stock_my_store hanya berisi data bila pengguna punya toko.",
			Parameters: object(map[string]any{
				"scope": enumParam("Jenis ringkasan.", "overview", "category_breakdown", "top_stores", "top_discounts", "low_stock_my_store"),
			}, "scope"),
		},
	}
}

// WriteTools hanya dikirim ke model bila pengguna memiliki toko. Handler tetap
// memeriksa kepemilikan pada setiap panggilan.
func WriteTools() []Tool {
	productFields := func() map[string]any {
		return map[string]any{
			"name":              strParam("Nama produk."),
			"category_template": categoryParam("Jenis pakaian yang menentukan model 3D."),
			"price":             numParam("Harga sebelum diskon dalam rupiah, bilangan bulat."),
			"discount_percent":  numParam("Diskon 0 sampai 99 persen."),
			"sizes":             sizesParam(),
			"color_name":        strParam("Nama warna, misalnya Navy."),
			"primary_color_hex": strParam("Warna utama format #RRGGBB."),
			"stock":             numParam("Jumlah stok, bilangan bulat >= 0."),
		}
	}
	createFields := productFields()
	createFields["store_id"] = strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya.")
	updateFields := productFields()
	updateFields["product_id"] = strParam("UUID produk milik pengguna. Cari dulu lewat get_my_store_products bila hanya tahu namanya.")
	updateFields["use_attached_photo"] = boolParam("true untuk mengganti warna/motif dengan foto yang dilampirkan pada pesan ini.")

	return []Tool{
		{
			Name:        "get_my_store_products",
			Description: "Daftar semua produk di toko milik pengguna, termasuk yang stoknya 0. Pakai untuk menemukan product_id.",
			Parameters: object(map[string]any{
				"query":             strParam("Kata kunci nama produk."),
				"category_template": categoryParam("Filter jenis pakaian."),
				"store_id":          strParam("UUID toko milik pengguna; kosongkan untuk semua tokonya."),
			}),
		},
		{
			Name:        "create_product",
			Description: "Tambah produk baru ke toko milik pengguna dan pajang di rak 3D. Bila ada foto terlampir, warna dan motifnya dipakai otomatis.",
			Parameters:  object(createFields, "name", "category_template", "price", "stock"),
		},
		{
			Name:        "update_product",
			Description: "Ubah satu produk milik pengguna. Isi hanya field yang ingin diubah.",
			Parameters:  object(updateFields, "product_id"),
		},
		{
			Name:        "bulk_update_my_products",
			Description: "Ubah diskon atau stok banyak produk sekaligus di toko milik pengguna.",
			Parameters: object(map[string]any{
				"filter_category":      categoryParam("Hanya produk jenis ini."),
				"filter_keyword":       strParam("Hanya produk yang namanya mengandung kata ini."),
				"set_discount_percent": numParam("Diskon baru 0 sampai 99 persen."),
				"adjust_stock_delta":   numParam("Tambah (positif) atau kurangi (negatif) stok."),
				"set_stock":            numParam("Setel stok ke angka ini."),
				"store_id":             strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya."),
			}),
		},
		{
			Name:        "delete_product",
			Description: "Minta penghapusan produk milik pengguna. Produk tidak langsung terhapus: pengguna akan melihat tombol konfirmasi.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk milik pengguna."),
			}, "product_id"),
		},
	}
}

func isWriteTool(name string) bool {
	for _, tool := range WriteTools() {
		if tool.Name == name {
			return true
		}
	}
	return false
}

// Executor ---------------------------------------------------------------------

// toolError adalah hasil gagal yang dikembalikan ke model, bukan error server.
type toolError struct {
	Code    string
	Message string
}

func (e *toolError) Error() string { return e.Code + ": " + e.Message }

func failure(code, message string) error { return &toolError{Code: code, Message: message} }

// executor menjalankan tool untuk satu pengguna dalam satu giliran chat dan
// mengumpulkan kartu serta aksi UI untuk respons.
type executor struct {
	data       Data
	products   ProductStore
	userID     string
	owned      []StoreRef
	activeID   string
	userLat    *float64
	userLng    *float64
	attachment *Attachment

	executed []string
	cards    Cards
	actions  []UIAction
	pending  *PendingDelete
}

func (e *executor) ownedName(storeID string) (string, bool) {
	for _, store := range e.owned {
		if store.ID == storeID {
			return store.Name, true
		}
	}
	return "", false
}

func (e *executor) ownedIDs() []string {
	ids := make([]string, 0, len(e.owned))
	for _, store := range e.owned {
		ids = append(ids, store.ID)
	}
	return ids
}

// targetStore memilih toko tujuan operasi tulis dan menolak toko orang lain.
func (e *executor) targetStore(requested string) (string, error) {
	if len(e.owned) == 0 {
		return "", failure("NO_STORE", "Pengguna belum memiliki toko. Arahkan untuk membuat toko dari peta di Dashboard.")
	}
	requested = strings.TrimSpace(requested)
	if requested != "" {
		if _, ok := e.ownedName(requested); !ok {
			return "", failure("FORBIDDEN_NOT_OWNER", "Toko itu bukan milik pengguna, jadi produknya tidak boleh diubah.")
		}
		return requested, nil
	}
	if _, ok := e.ownedName(e.activeID); ok {
		return e.activeID, nil
	}
	return e.owned[0].ID, nil
}

// findOwnedProduct mencari produk di toko milik pengguna. Produk yang ada di
// toko lain menghasilkan FORBIDDEN_NOT_OWNER.
func (e *executor) findOwnedProduct(ctx context.Context, productID string) (dashboard.Product, error) {
	productID = strings.TrimSpace(productID)
	if !uuidPattern.MatchString(productID) {
		return dashboard.Product{}, failure("INVALID_PRODUCT_ID", "product_id harus UUID. Cari dulu lewat get_my_store_products.")
	}
	for _, store := range e.owned {
		product, err := e.products.GetProduct(ctx, store.ID, productID)
		if err == nil {
			return product, nil
		}
		if !errors.Is(err, dashboard.ErrNotFound) {
			return dashboard.Product{}, err
		}
	}
	hits, err := e.data.SearchProducts(ctx, ProductFilter{ID: productID, Limit: 1})
	if err != nil {
		return dashboard.Product{}, err
	}
	if len(hits) > 0 {
		return dashboard.Product{}, failure("FORBIDDEN_NOT_OWNER", "Produk itu milik toko lain, jadi tidak boleh diubah oleh pengguna ini.")
	}
	return dashboard.Product{}, failure("NOT_FOUND", "Produk tidak ditemukan.")
}

func (e *executor) record(name string) {
	for _, existing := range e.executed {
		if existing == name {
			return
		}
	}
	e.executed = append(e.executed, name)
}

func (e *executor) addProductCards(items ...ProductHit) {
	for _, item := range items {
		if len(e.cards.Products) >= maxCardItems {
			return
		}
		duplicate := false
		for _, existing := range e.cards.Products {
			if existing.ID == item.ID {
				duplicate = true
				break
			}
		}
		if !duplicate {
			e.cards.Products = append(e.cards.Products, item)
		}
	}
}

func (e *executor) addStoreCards(items ...StoreHit) {
	for _, item := range items {
		if len(e.cards.Stores) >= maxCardItems {
			return
		}
		duplicate := false
		for _, existing := range e.cards.Stores {
			if existing.ID == item.ID {
				duplicate = true
				break
			}
		}
		if !duplicate {
			e.cards.Stores = append(e.cards.Stores, item)
		}
	}
}

func (e *executor) refresh(storeID, category string) {
	for index, action := range e.actions {
		if action.Type == "REFRESH_3D_STORE" && action.StoreID == storeID {
			e.actions[index].FocusCategory = category
			return
		}
	}
	e.actions = append(e.actions, UIAction{Type: "REFRESH_3D_STORE", StoreID: storeID, FocusCategory: category})
}

// Run menjalankan satu tool dan selalu mengembalikan JSON untuk model. Error
// kedua hanya untuk kegagalan server (database mati dan sejenisnya).
func (e *executor) Run(ctx context.Context, name string, args json.RawMessage) (json.RawMessage, error) {
	if len(args) == 0 || string(args) == "null" {
		args = json.RawMessage(`{}`)
	}
	if isWriteTool(name) && len(e.owned) == 0 {
		return encodeResult(nil, failure("FORBIDDEN_NOT_OWNER", "Hanya pemilik toko yang dapat mengubah produk. Arahkan pengguna membuat toko di Dashboard."))
	}
	var (
		result any
		err    error
	)
	switch name {
	case "search_products":
		result, err = e.searchProducts(ctx, args)
	case "search_stores":
		result, err = e.searchStores(ctx, args)
	case "get_store_detail":
		result, err = e.storeDetail(ctx, args)
	case "get_product_detail":
		result, err = e.productDetail(ctx, args)
	case "get_project_database_summary":
		result, err = e.summary(ctx, args)
	case "get_my_store_products":
		result, err = e.myProducts(ctx, args)
	case "create_product":
		result, err = e.createProduct(ctx, args)
	case "update_product":
		result, err = e.updateProduct(ctx, args)
	case "bulk_update_my_products":
		result, err = e.bulkUpdate(ctx, args)
	case "delete_product":
		result, err = e.requestDelete(ctx, args)
	default:
		err = failure("UNKNOWN_TOOL", "Tool tidak dikenal.")
	}
	var toolErr *toolError
	var validation *dashboard.ValidationError
	switch {
	case err == nil:
		e.record(name)
	case errors.As(err, &toolErr):
	case errors.As(err, &validation):
		err = failure("INVALID_INPUT", fmt.Sprintf("%s: %s", validation.Field, validation.Message))
	case errors.Is(err, dashboard.ErrNotFound), errors.Is(err, ErrNotFound):
		err = failure("NOT_FOUND", "Data tidak ditemukan.")
	default:
		return nil, err
	}
	return encodeResult(result, err)
}

func encodeResult(result any, err error) (json.RawMessage, error) {
	var payload map[string]any
	var toolErr *toolError
	if errors.As(err, &toolErr) {
		payload = map[string]any{"ok": false, "error": toolErr.Code, "message": toolErr.Message}
	} else {
		payload = map[string]any{"ok": true, "result": result}
	}
	return json.Marshal(payload)
}

func decodeArgs(args json.RawMessage, dst any) error {
	if err := json.Unmarshal(args, dst); err != nil {
		return failure("INVALID_ARGUMENTS", "Argumen tool tidak valid: "+err.Error())
	}
	return nil
}

func clampLimit(value *float64, fallback, maximum int) int {
	if value == nil || *value < 1 {
		return fallback
	}
	return int(math.Min(float64(maximum), math.Floor(*value)))
}

func validCategory(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value == "" {
		return "", nil
	}
	if _, ok := categoryCode(value); !ok {
		return "", failure("INVALID_CATEGORY", "Kategori harus salah satu dari: "+strings.Join(Categories, ", "))
	}
	return value, nil
}

func validStoreID(value string) (string, error) {
	value = strings.TrimSpace(value)
	if value != "" && !uuidPattern.MatchString(value) {
		return "", failure("INVALID_STORE_ID", "store_id harus UUID. Cari dulu lewat search_stores.")
	}
	return value, nil
}

// Read tools ------------------------------------------------------------------

func (e *executor) searchProducts(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Query          string   `json:"query"`
		Category       string   `json:"category_template"`
		MinPrice       *float64 `json:"min_price"`
		MaxPrice       *float64 `json:"max_price"`
		OnlyDiscounted bool     `json:"only_discounted"`
		Size           string   `json:"size"`
		Color          string   `json:"color"`
		InStockOnly    *bool    `json:"in_stock_only"`
		StoreID        string   `json:"store_id"`
		SortBy         string   `json:"sort_by"`
		Limit          *float64 `json:"limit"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	category, err := validCategory(in.Category)
	if err != nil {
		return nil, err
	}
	storeID, err := validStoreID(in.StoreID)
	if err != nil {
		return nil, err
	}
	filter := ProductFilter{
		Query:          strings.TrimSpace(in.Query),
		Category:       category,
		MinPrice:       in.MinPrice,
		MaxPrice:       in.MaxPrice,
		OnlyDiscounted: in.OnlyDiscounted,
		Size:           strings.TrimSpace(in.Size),
		Color:          strings.TrimSpace(in.Color),
		InStockOnly:    in.InStockOnly == nil || *in.InStockOnly,
		SortBy:         in.SortBy,
		Limit:          clampLimit(in.Limit, 10, maxSearchLimit),
	}
	if storeID != "" {
		filter.StoreIDs = []string{storeID}
	}
	hits, err := e.data.SearchProducts(ctx, filter)
	if err != nil {
		return nil, err
	}
	e.addProductCards(hits...)
	return map[string]any{"count": len(hits), "products": hits}, nil
}

func (e *executor) searchStores(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Query       string   `json:"query"`
		MinRating   *float64 `json:"min_rating"`
		HasCategory string   `json:"has_category"`
		NearLat     *float64 `json:"near_lat"`
		NearLng     *float64 `json:"near_lng"`
		RadiusKm    *float64 `json:"radius_km"`
		SortBy      string   `json:"sort_by"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	category, err := validCategory(in.HasCategory)
	if err != nil {
		return nil, err
	}
	filter := StoreFilter{
		Query:       strings.TrimSpace(in.Query),
		MinRating:   in.MinRating,
		HasCategory: category,
		SortBy:      in.SortBy,
		Limit:       10,
		RadiusKm:    10,
	}
	if in.RadiusKm != nil && *in.RadiusKm > 0 {
		filter.RadiusKm = math.Min(100, *in.RadiusKm)
	}
	lat, lng := in.NearLat, in.NearLng
	if (lat == nil || lng == nil) && in.SortBy == "nearest" {
		lat, lng = e.userLat, e.userLng
	}
	if lat != nil && lng != nil {
		if *lat < -90 || *lat > 90 || *lng < -180 || *lng > 180 {
			return nil, failure("INVALID_LOCATION", "Koordinat di luar jangkauan.")
		}
		filter.NearLat, filter.NearLng = lat, lng
	} else if in.SortBy == "nearest" {
		return nil, failure("LOCATION_UNKNOWN", "Lokasi pengguna belum diketahui. Minta pengguna menekan tombol lokasi di peta.")
	}
	hits, err := e.data.SearchStores(ctx, filter)
	if err != nil {
		return nil, err
	}
	e.addStoreCards(hits...)
	return map[string]any{"count": len(hits), "stores": hits}, nil
}

func (e *executor) storeDetail(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID   string `json:"store_id"`
		StoreName string `json:"store_name"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	storeID, err := validStoreID(in.StoreID)
	if err != nil {
		return nil, err
	}
	name := strings.TrimSpace(in.StoreName)
	if storeID == "" && name == "" {
		return nil, failure("MISSING_STORE", "Isi store_id atau store_name.")
	}
	detail, err := e.data.StoreDetail(ctx, storeID, name)
	if err != nil {
		return nil, err
	}
	e.addStoreCards(detail.Store)
	return detail, nil
}

func (e *executor) productDetail(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string `json:"product_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	id := strings.TrimSpace(in.ProductID)
	if !uuidPattern.MatchString(id) {
		return nil, failure("INVALID_PRODUCT_ID", "product_id harus UUID. Cari dulu lewat search_products.")
	}
	hits, err := e.data.SearchProducts(ctx, ProductFilter{ID: id, Limit: 1})
	if err != nil {
		return nil, err
	}
	if len(hits) == 0 {
		return nil, failure("NOT_FOUND", "Produk tidak ditemukan.")
	}
	e.addProductCards(hits[0])
	return hits[0], nil
}

func (e *executor) summary(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Scope string `json:"scope"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	switch in.Scope {
	case "overview", "category_breakdown", "top_stores", "top_discounts":
	case "low_stock_my_store":
		if len(e.owned) == 0 {
			return nil, failure("NO_STORE", "Pengguna belum memiliki toko.")
		}
	default:
		return nil, failure("INVALID_SCOPE", "scope tidak dikenal.")
	}
	return e.data.Summary(ctx, in.Scope, e.ownedIDs())
}

// Write tools -----------------------------------------------------------------

func toHit(product dashboard.Product, storeName string) ProductHit {
	hit := ProductHit{
		ID:              product.ID,
		StoreID:         product.StoreID,
		StoreName:       storeName,
		Name:            product.Name,
		Category:        product.Category,
		Price:           product.Price,
		DiscountPercent: product.DiscountPercent,
		FinalPrice:      FinalPrice(product.Price, product.DiscountPercent),
		Sizes:           splitSizes(product.Sizes),
		PrimaryColor:    product.Appearance.PrimaryColor,
		Stock:           product.Stock,
	}
	if product.ColorName != nil {
		hit.ColorName = *product.ColorName
	}
	return hit
}

// FinalPrice sama dengan finalPrice() di catalog.ts.
func FinalPrice(price, discount float64) int64 {
	discount = math.Min(99, math.Max(0, discount))
	return int64(math.Floor(price*(1-discount/100) + 0.5))
}

func splitSizes(raw string) []string {
	sizes := make([]string, 0)
	for _, part := range strings.Split(raw, ",") {
		if size := strings.TrimSpace(part); size != "" {
			sizes = append(sizes, size)
		}
	}
	return sizes
}

// sizesArg menerima ["M","L"] maupun "M, L".
func sizesArg(raw json.RawMessage) (string, bool, error) {
	if len(raw) == 0 || string(raw) == "null" {
		return "", false, nil
	}
	var list []string
	if err := json.Unmarshal(raw, &list); err == nil {
		return strings.Join(list, ", "), true, nil
	}
	var text string
	if err := json.Unmarshal(raw, &text); err == nil {
		return text, true, nil
	}
	return "", false, failure("INVALID_SIZES", "sizes harus daftar teks.")
}

func wholeNumber(field string, value float64) (int, error) {
	if math.IsNaN(value) || value != math.Trunc(value) {
		return 0, failure("INVALID_INPUT", field+" harus bilangan bulat.")
	}
	return int(value), nil
}

func (e *executor) myProducts(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Query    string `json:"query"`
		Category string `json:"category_template"`
		StoreID  string `json:"store_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	category, err := validCategory(in.Category)
	if err != nil {
		return nil, err
	}
	stores := e.owned
	if id := strings.TrimSpace(in.StoreID); id != "" {
		name, ok := e.ownedName(id)
		if !ok {
			return nil, failure("FORBIDDEN_NOT_OWNER", "Toko itu bukan milik pengguna.")
		}
		stores = []StoreRef{{ID: id, Name: name}}
	}
	query := strings.ToLower(strings.TrimSpace(in.Query))
	items := make([]ProductHit, 0)
	for _, store := range stores {
		products, err := e.products.ListProducts(ctx, store.ID)
		if err != nil {
			return nil, err
		}
		for _, product := range products {
			if category != "" && product.Category != category {
				continue
			}
			if query != "" && !strings.Contains(strings.ToLower(product.Name), query) {
				continue
			}
			items = append(items, toHit(product, store.Name))
		}
	}
	return map[string]any{"count": len(items), "products": items}, nil
}

type productArgs struct {
	StoreID         string          `json:"store_id"`
	ProductID       string          `json:"product_id"`
	Name            *string         `json:"name"`
	Category        *string         `json:"category_template"`
	Price           *float64        `json:"price"`
	DiscountPercent *float64        `json:"discount_percent"`
	Sizes           json.RawMessage `json:"sizes"`
	ColorName       *string         `json:"color_name"`
	PrimaryColorHex *string         `json:"primary_color_hex"`
	Stock           *float64        `json:"stock"`
	UseAttached     bool            `json:"use_attached_photo"`
}

// apply menimpa field input dengan argumen yang diisi model.
func (in productArgs) apply(input *dashboard.ProductInput, colorFromName bool) error {
	if in.Name != nil {
		input.Name = *in.Name
	}
	if in.Category != nil {
		category, err := validCategory(*in.Category)
		if err != nil {
			return err
		}
		if category != "" {
			input.Category = category
		}
	}
	if in.Price != nil {
		price, err := wholeNumber("price", *in.Price)
		if err != nil {
			return err
		}
		input.Price = float64(price)
	}
	if in.DiscountPercent != nil {
		input.DiscountPercent = *in.DiscountPercent
	}
	if sizes, ok, err := sizesArg(in.Sizes); err != nil {
		return err
	} else if ok {
		input.Sizes = sizes
	}
	if in.Stock != nil {
		stock, err := wholeNumber("stock", *in.Stock)
		if err != nil {
			return err
		}
		input.Stock = stock
	}
	if in.ColorName != nil {
		name := strings.TrimSpace(*in.ColorName)
		input.ColorName = &name
		if hex, ok := colorHexFor(name); ok && colorFromName && in.PrimaryColorHex == nil {
			input.Appearance.PrimaryColor = hex
			input.Appearance.SecondaryColor = shade(hex, 0.78)
		}
	}
	if in.PrimaryColorHex != nil {
		hex := strings.ToUpper(strings.TrimSpace(*in.PrimaryColorHex))
		input.Appearance.PrimaryColor = hex
		input.Appearance.SecondaryColor = shade(hex, 0.78)
	}
	return nil
}

func (e *executor) applyAttachment(input *dashboard.ProductInput) {
	a := e.attachment
	input.Appearance.PrimaryColor = a.PrimaryColor
	input.Appearance.SecondaryColor = a.SecondaryColor
	input.Appearance.TextureMode = a.TextureMode
	input.Appearance.PatternTexture = a.PatternTexture
	if input.ColorName == nil && strings.TrimSpace(a.ColorName) != "" {
		name := strings.TrimSpace(a.ColorName)
		input.ColorName = &name
	}
}

func (e *executor) createProduct(ctx context.Context, args json.RawMessage) (any, error) {
	var in productArgs
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	if in.Name == nil || in.Category == nil || in.Price == nil || in.Stock == nil {
		return nil, failure("MISSING_FIELDS", "Nama, kategori, harga, dan stok wajib diisi. Tanyakan yang belum disebut pengguna.")
	}
	input := dashboard.ProductInput{
		Appearance: dashboard.Appearance{PrimaryColor: "#8A8F98", SecondaryColor: "#6B7079", TextureMode: "plain"},
	}
	// Foto terlampir menentukan warna dulu; nama warna dari model hanya label.
	colorFromName := e.attachment == nil
	if e.attachment != nil {
		e.applyAttachment(&input)
	}
	if err := in.apply(&input, colorFromName); err != nil {
		return nil, err
	}
	if err := input.Normalize(); err != nil {
		return nil, err
	}
	product, err := e.products.CreateProduct(ctx, storeID, input)
	if err != nil {
		return nil, err
	}
	name, _ := e.ownedName(storeID)
	hit := toHit(product, name)
	e.addProductCards(hit)
	e.refresh(storeID, product.Category)
	return map[string]any{"product": hit, "used_attached_photo": e.attachment != nil}, nil
}

func (e *executor) updateProduct(ctx context.Context, args json.RawMessage) (any, error) {
	var in productArgs
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	current, err := e.findOwnedProduct(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	input := dashboard.ProductInput{
		Name:            current.Name,
		Category:        current.Category,
		Price:           current.Price,
		Stock:           current.Stock,
		Sizes:           current.Sizes,
		DiscountPercent: current.DiscountPercent,
		ColorName:       current.ColorName,
		Appearance:      current.Appearance,
	}
	useAttachment := in.UseAttached && e.attachment != nil
	if in.UseAttached && e.attachment == nil {
		return nil, failure("NO_ATTACHMENT", "Tidak ada foto terlampir pada pesan ini.")
	}
	if useAttachment {
		e.applyAttachment(&input)
	}
	// Ganti nama warna tanpa hex dan tanpa foto: tebak warnanya agar rak 3D ikut berubah.
	if err := in.apply(&input, !useAttachment && current.Appearance.TextureMode == "plain"); err != nil {
		return nil, err
	}
	if err := input.Normalize(); err != nil {
		return nil, err
	}
	product, err := e.products.UpdateProduct(ctx, current.StoreID, current.ID, input)
	if err != nil {
		return nil, err
	}
	name, _ := e.ownedName(product.StoreID)
	hit := toHit(product, name)
	e.addProductCards(hit)
	e.refresh(product.StoreID, product.Category)
	return map[string]any{"product": hit}, nil
}

func (e *executor) bulkUpdate(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Category   string   `json:"filter_category"`
		Keyword    string   `json:"filter_keyword"`
		Discount   *float64 `json:"set_discount_percent"`
		StockDelta *float64 `json:"adjust_stock_delta"`
		SetStock   *float64 `json:"set_stock"`
		StoreID    string   `json:"store_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if in.Discount == nil && in.StockDelta == nil && in.SetStock == nil {
		return nil, failure("NOTHING_TO_CHANGE", "Isi set_discount_percent, adjust_stock_delta, atau set_stock.")
	}
	if in.StockDelta != nil && in.SetStock != nil {
		return nil, failure("CONFLICTING_STOCK", "Pilih salah satu: adjust_stock_delta atau set_stock.")
	}
	category, err := validCategory(in.Category)
	if err != nil {
		return nil, err
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	products, err := e.products.ListProducts(ctx, storeID)
	if err != nil {
		return nil, err
	}
	keyword := strings.ToLower(strings.TrimSpace(in.Keyword))
	matched := make([]dashboard.Product, 0)
	for _, product := range products {
		if category != "" && product.Category != category {
			continue
		}
		if keyword != "" && !strings.Contains(strings.ToLower(product.Name), keyword) {
			continue
		}
		matched = append(matched, product)
	}
	if len(matched) == 0 {
		return map[string]any{"updated": 0, "message": "Tidak ada produk yang cocok dengan filter."}, nil
	}
	if len(matched) > maxBulkProducts {
		return nil, failure("TOO_MANY_PRODUCTS", fmt.Sprintf("Filter mengenai %d produk; persempit filternya (maksimal %d).", len(matched), maxBulkProducts))
	}
	storeName, _ := e.ownedName(storeID)
	updated := make([]ProductHit, 0, len(matched))
	for _, product := range matched {
		input := dashboard.ProductInput{
			Name: product.Name, Category: product.Category, Price: product.Price, Stock: product.Stock,
			Sizes: product.Sizes, DiscountPercent: product.DiscountPercent, ColorName: product.ColorName,
			Appearance: product.Appearance,
		}
		if in.Discount != nil {
			input.DiscountPercent = *in.Discount
		}
		if in.SetStock != nil {
			stock, err := wholeNumber("set_stock", *in.SetStock)
			if err != nil {
				return nil, err
			}
			input.Stock = stock
		}
		if in.StockDelta != nil {
			delta, err := wholeNumber("adjust_stock_delta", *in.StockDelta)
			if err != nil {
				return nil, err
			}
			input.Stock = max(0, input.Stock+delta)
		}
		if err := input.Normalize(); err != nil {
			return nil, err
		}
		saved, err := e.products.UpdateProduct(ctx, storeID, product.ID, input)
		if err != nil {
			return nil, err
		}
		updated = append(updated, toHit(saved, storeName))
	}
	focus := ""
	if category != "" {
		focus = category
	}
	e.refresh(storeID, focus)
	return map[string]any{"updated": len(updated), "products": updated}, nil
}

func (e *executor) requestDelete(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string `json:"product_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	product, err := e.findOwnedProduct(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	e.pending = &PendingDelete{ProductID: product.ID, ProductName: product.Name, StoreID: product.StoreID}
	return map[string]any{
		"status":  "awaiting_user_confirmation",
		"product": product.Name,
		"message": "Produk belum dihapus. Pengguna melihat tombol konfirmasi; minta mereka menekannya bila yakin.",
	}, nil
}

// Colors ----------------------------------------------------------------------

var colorNames = []struct {
	words []string
	hex   string
}{
	{[]string{"hitam", "black"}, "#1F1F22"},
	{[]string{"putih", "white"}, "#F4F4F1"},
	{[]string{"navy", "dongker"}, "#1E3A5F"},
	{[]string{"royal", "biru tua"}, "#4169E1"},
	{[]string{"biru muda", "baby blue", "sky"}, "#8FCDF3"},
	{[]string{"biru", "blue"}, "#3D6FB6"},
	{[]string{"pink", "merah muda", "dusty"}, "#E8A0B4"},
	{[]string{"merah marun", "maroon", "marun"}, "#7A2E3A"},
	{[]string{"merah", "red"}, "#C0392B"},
	{[]string{"hijau army", "army", "olive", "zaitun"}, "#5B6B3A"},
	{[]string{"hijau", "green", "sage"}, "#3E8E5E"},
	{[]string{"kuning", "yellow", "mustard"}, "#E0B43C"},
	{[]string{"oranye", "orange", "jingga"}, "#E07B39"},
	{[]string{"ungu", "purple", "lilac", "lavender"}, "#7B5EA7"},
	{[]string{"coklat", "cokelat", "brown", "mocca", "moka"}, "#7B5236"},
	{[]string{"krem", "cream", "beige", "nude"}, "#E6D5B8"},
	{[]string{"abu", "grey", "gray", "abu-abu"}, "#8A8F98"},
	{[]string{"denim"}, "#3B5B8C"},
	{[]string{"khaki", "khakis"}, "#BDA77A"},
}

func colorHexFor(name string) (string, bool) {
	lower := strings.ToLower(name)
	for _, entry := range colorNames {
		for _, word := range entry.words {
			if strings.Contains(lower, word) {
				return entry.hex, true
			}
		}
	}
	return "", false
}

// shade menggelapkan warna #RRGGBB untuk warna kedua garmen.
func shade(hex string, factor float64) string {
	var r, g, b int
	if _, err := fmt.Sscanf(strings.TrimPrefix(hex, "#"), "%02x%02x%02x", &r, &g, &b); err != nil || len(hex) != 7 {
		return hex
	}
	scale := func(value int) int { return int(math.Round(float64(value) * factor)) }
	return fmt.Sprintf("#%02X%02X%02X", scale(r), scale(g), scale(b))
}
