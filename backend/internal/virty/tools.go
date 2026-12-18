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
	"virtualy/backend/internal/ratelimit"
)

// ProductStore adalah operasi produk dari repository dashboard. Virty memakai
// repository yang sama dengan form produk sehingga validasinya identik.
type ProductStore interface {
	ListProducts(ctx context.Context, storeID string) ([]dashboard.Product, error)
	GetProduct(ctx context.Context, storeID, productID string) (dashboard.Product, error)
	CreateProduct(ctx context.Context, storeID string, input dashboard.ProductInput) (dashboard.Product, error)
	UpdateProduct(ctx context.Context, storeID, productID string, input dashboard.ProductInput) (dashboard.Product, error)
	DeleteProduct(ctx context.Context, storeID, productID string) error
	// RestoreProducts mengaktifkan kembali produk nonaktif yang cocok dengan
	// filter nama/kategori (keyword/category kosong = semua) di sebuah toko.
	RestoreProducts(ctx context.Context, storeID, keyword, category string) ([]dashboard.Product, error)
}

const (
	maxSearchLimit  = 20
	maxBulkProducts = 100
	maxCardItems    = 6
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// orderCodePattern mengikuti payment.NewOrderCode (ORD-YYYYMMDD-6heksadesimal).
var orderCodePattern = regexp.MustCompile(`^ORD-\d{8}-[0-9A-Fa-f]{6}$`)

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
			Description: "Cari toko UMKM dan lihat hasilnya sebagai kartu: berdasarkan wilayah (region), kata kunci, rating, kategori, atau toko terdekat dari sebuah titik (radius dalam km). Pakai ini untuk MENJAWAB pertanyaan seperti 'ada toko apa saja di Bogor' — lalu ringkas hasilnya (nama, jumlah, rating).",
			Parameters: object(map[string]any{
				"query":        strParam("Nama toko atau kata kunci alamat."),
				"region":       strParam("Nama kota/kabupaten, misalnya Bogor, Bandung, Jakarta Selatan. Tanpa prefiks Kota/Kabupaten juga boleh."),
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
		{
			Name:        "get_my_orders",
			Description: "Daftar pesanan milik pengguna sendiri sebagai pembeli: kode, status (pending/paid/expired/cancelled/refunded), total, dan barangnya. Pakai untuk 'pesanan saya sampai mana', 'riwayat belanja saya'.",
			Parameters: object(map[string]any{
				"limit": numParam("Jumlah pesanan terbaru, bawaan 5, maksimal 20."),
			}),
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
			Description: "Tambah produk baru ke toko milik pengguna dan pajang di rak 3D. WAJIB ada foto produk terlampir pada pesan ini (tombol foto di widget): warna, motif, dan foto produk diambil dari foto itu, dan ukuran (sizes) juga wajib diisi. Bila belum ada foto atau ukuran, minta pengguna memberikannya dulu — jangan memanggil tool ini tanpa foto dan ukuran. Jangan meminta pengguna mengetik nama/kode warna.",
			Parameters:  object(createFields, "name", "category_template", "price", "sizes", "stock"),
		},
		{
			Name:        "update_product",
			Description: "Ubah satu produk milik pengguna. Isi hanya field yang ingin diubah. Warna/motif/foto hanya bisa diubah lewat foto baru: lampirkan foto dan isi use_attached_photo=true. Bila pengguna ingin ganti warna tanpa foto, minta fotonya dulu.",
			Parameters:  object(updateFields, "product_id"),
		},
		{
			Name:        "bulk_update_my_products",
			Description: "Ubah harga, diskon, stok, atau kategori banyak produk sekaligus di toko milik pengguna berdasarkan filter nama/kategori. Maksimal 100 produk per panggilan.",
			Parameters: object(map[string]any{
				"filter_category":      categoryParam("Hanya produk jenis ini."),
				"filter_keyword":       strParam("Hanya produk yang namanya mengandung kata ini."),
				"set_price":            numParam("Harga baru sebelum diskon dalam rupiah, bilangan bulat > 0."),
				"set_discount_percent": numParam("Diskon baru 0 sampai 99 persen."),
				"adjust_stock_delta":   numParam("Tambah (positif) atau kurangi (negatif) stok."),
				"set_stock":            numParam("Setel stok ke angka ini."),
				"set_category":         categoryParam("Pindahkan semua produk yang cocok ke jenis pakaian ini."),
				"store_id":             strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya."),
			}),
		},
		{
			Name:        "delete_product",
			Description: "Minta penghapusan satu produk milik pengguna. Produk tidak langsung terhapus: pengguna akan melihat tombol konfirmasi.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk milik pengguna."),
			}, "product_id"),
		},
		{
			Name:        "bulk_delete_my_products",
			Description: "Minta penghapusan banyak produk sekaligus cukup dari nama/kategorinya (misal 'hapus semua sepatu'). Wajib isi filter_keyword, filter_category, atau all_products=true (untuk SEMUA produk toko). Tidak langsung terhapus: pengguna melihat daftar produk dan tombol konfirmasi. Maksimal 100 produk. Produk yang terhapus masih bisa dipulihkan lewat restore_product.",
			Parameters: object(map[string]any{
				"filter_keyword":  strParam("Hapus produk yang namanya mengandung kata ini."),
				"filter_category": categoryParam("Hapus semua produk jenis ini."),
				"all_products":    boolParam("true untuk menghapus SEMUA produk di toko (tetap lewat konfirmasi)."),
				"store_id":        strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya."),
			}),
		},
		{
			Name:        "get_sales_summary",
			Description: "Analitik penjualan toko milik pengguna: omzet (rupiah), jumlah transaksi paid/pending/batal, rata-rata nilai pesanan, dan produk terlaris. Untuk 'berapa omzet saya', 'penjualan minggu ini', 'produk apa yang paling laku'.",
			Parameters: object(map[string]any{
				"period":   enumParam("Periode pesanan.", "today", "7d", "30d", "all"),
				"store_id": strParam("UUID toko milik pengguna; kosongkan untuk semua tokonya."),
			}),
		},
		{
			Name:        "get_store_orders",
			Description: "Daftar pesanan masuk di toko milik pengguna (sebagai penjual): kode, status, pembeli tidak ditampilkan, total, dan barangnya. Untuk 'ada pesanan baru?', 'pesanan yang belum dibayar'.",
			Parameters: object(map[string]any{
				"store_id": strParam("UUID toko milik pengguna; kosongkan untuk toko aktif/pertama."),
				"limit":    numParam("Jumlah pesanan terbaru, bawaan 10, maksimal 20."),
			}),
		},
		{
			Name:        "verify_voucher",
			Description: "Periksa voucher pembeli yang ditunjukkan di toko milik pengguna (kode VRT-XXXX-XXXX atau isi QR). Melaporkan status pesanan, status voucher (active/redeemed/expired), total, barang, dan apakah bisa ditukar. Hanya membaca, tidak mengubah apa pun. Pakai sebelum redeem_voucher.",
			Parameters: object(map[string]any{
				"code": strParam("Kode voucher (VRT-XXXX-XXXX) atau isi QR lengkap dari pembeli."),
			}, "code"),
		},
		{
			Name:        "redeem_voucher",
			Description: "Minta penukaran voucher aktif milik toko pengguna (barang diserahkan ke pembeli). SEKALI PAKAI dan tidak bisa dibatalkan. Tidak langsung ditukar: pengguna melihat ringkasan voucher dan tombol konfirmasi; minta mereka menekannya bila yakin. Disarankan verify_voucher dulu. Voucher harus untuk toko milik pengguna sendiri.",
			Parameters: object(map[string]any{
				"code": strParam("Kode voucher (VRT-XXXX-XXXX) atau isi QR lengkap yang akan ditukar."),
			}, "code"),
		},
		{
			Name:        "restore_product",
			Description: "Pulihkan (aktifkan kembali) produk yang sebelumnya diturunkan/dihapus dari toko milik pengguna, berdasarkan nama/kategori. Produk yang dihapus sebenarnya hanya dinonaktifkan, jadi bisa dikembalikan ke rak. Wajib isi filter_keyword, filter_category, atau all_products=true.",
			Parameters: object(map[string]any{
				"filter_keyword":  strParam("Pulihkan produk nonaktif yang namanya mengandung kata ini."),
				"filter_category": categoryParam("Pulihkan semua produk nonaktif jenis ini."),
				"all_products":    boolParam("true untuk memulihkan semua produk nonaktif di toko."),
				"store_id":        strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya."),
			}),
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

// isDBWriteTool menandai tool yang langsung menulis ke database. Tool ini
// dibatasi per pengguna (sama dengan batas tulis dashboard) karena satu giliran
// chat bisa memicu banyak tool call; tanpa ini batas 20 chat/menit bisa
// berlipat menjadi ratusan tulis/menit. Tool konfirmasi (delete/redeem) tidak
// menulis di sini — eksekusinya lewat jalur konfirmasi yang juga dibatasi.
func isDBWriteTool(name string) bool {
	switch name {
	case "create_product", "update_product", "bulk_update_my_products",
		"create_store", "update_store", "update_store_theme",
		"restore_product", "restore_store":
		return true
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
	stores     StoreWriter
	vouchers   VoucherService
	userID     string
	owned      []StoreRef
	view       string
	activeID   string
	userLat    *float64
	userLng    *float64
	attachment *Attachment
	cart       []CartItem
	worn       []WornGarment
	// geocode mengubah alamat menjadi koordinat (Nominatim); nil = nonaktif.
	geocode func(ctx context.Context, address string) (float64, float64, error)
	// writeLimiter membatasi tulis database per pengguna lintas giliran chat.
	writeLimiter *ratelimit.Limiter

	executed []string
	cards    Cards
	actions  []UIAction
	pending  *PendingDelete
	redeem   *PendingRedeem
	consumed bool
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
		return "", failure("NO_STORE", "Pengguna belum memiliki toko. Tawarkan membuatkan toko lewat create_store.")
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
		return encodeResult(nil, failure("FORBIDDEN_NOT_OWNER", "Hanya pemilik toko yang dapat mengubah produk. Tawarkan membuatkan toko lewat create_store."))
	}
	if isDBWriteTool(name) && e.writeLimiter != nil {
		if ok, _ := e.writeLimiter.Allow(e.userID); !ok {
			return encodeResult(nil, failure("WRITE_RATE_LIMITED", "Terlalu banyak perubahan dalam satu menit. Tunggu sebentar lalu coba lagi."))
		}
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
	case "create_store":
		result, err = e.createStore(ctx, args)
	case "update_store":
		result, err = e.updateStore(ctx, args)
	case "update_store_theme":
		result, err = e.updateStoreTheme(ctx, args)
	case "delete_store":
		result, err = e.deleteStore(ctx, args)
	case "get_sales_summary":
		result, err = e.salesSummary(ctx, args)
	case "get_store_orders":
		result, err = e.storeOrders(ctx, args)
	case "get_my_orders":
		result, err = e.myOrders(ctx, args)
	case "bulk_delete_my_products":
		result, err = e.bulkDelete(ctx, args)
	case "verify_voucher":
		result, err = e.verifyVoucher(ctx, args)
	case "redeem_voucher":
		result, err = e.redeemVoucher(ctx, args)
	case "restore_product":
		result, err = e.restoreProduct(ctx, args)
	case "restore_store":
		result, err = e.restoreStore(ctx, args)
	case "visit_store":
		result, err = e.visitStore(ctx, args)
	case "show_store_on_map":
		result, err = e.showStoreOnMap(ctx, args)
	case "apply_store_filters":
		result, err = e.applyStoreFilters(ctx, args)
	case "locate_me":
		result, err = e.locateMe(ctx, args)
	case "set_map_view":
		result, err = e.setMapView(ctx, args)
	case "focus_product":
		result, err = e.focusProduct(ctx, args)
	case "walk_to":
		result, err = e.walkTo(ctx, args)
	case "add_to_cart":
		result, err = e.addToCart(ctx, args)
	case "update_cart_item":
		result, err = e.updateCartItem(ctx, args)
	case "remove_from_cart":
		result, err = e.removeFromCart(ctx, args)
	case "clear_cart":
		result, err = e.clearCart(ctx, args)
	case "try_on_product":
		result, err = e.tryOnProduct(ctx, args)
	case "open_cart":
		result, err = e.openCart(ctx, args)
	case "exit_store":
		result, err = e.exitStore(ctx, args)
	case "open_page":
		result, err = e.openPage(ctx, args)
	case "exit_tryon":
		result, err = e.exitTryOn(ctx, args)
	case "remove_garment":
		result, err = e.removeGarment(ctx, args)
	case "take_hd_photo":
		result, err = e.takeHdPhoto(ctx, args)
	case "download_photo":
		result, err = e.downloadPhoto(ctx, args)
	case "camera":
		result, err = e.camera(ctx, args)
	case "set_theme":
		result, err = e.setTheme(ctx, args)
	case "control_audio":
		result, err = e.controlAudio(ctx, args)
	case "control_tour":
		result, err = e.controlTour(ctx, args)
	case "upload_tryon_photo":
		result, err = e.uploadTryOnPhoto(ctx, args)
	case "logout":
		result, err = e.logout(ctx, args)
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
	case errors.Is(err, dashboard.ErrStoreLimit):
		err = failure("STORE_LIMIT", "Setiap pengguna hanya boleh memiliki 1 toko. Pengguna sudah punya toko; tawarkan mengubahnya lewat update_store, bukan membuat lagi.")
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
		Region      string   `json:"region"`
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
		Region:      strings.TrimSpace(in.Region),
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

func (e *executor) salesSummary(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Period  string `json:"period"`
		StoreID string `json:"store_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if len(e.owned) == 0 {
		return nil, failure("NO_STORE", "Pengguna belum memiliki toko, jadi belum ada penjualan.")
	}
	period := strings.TrimSpace(in.Period)
	switch period {
	case "", "all":
		period = "all"
	case "today", "7d", "30d":
	default:
		return nil, failure("INVALID_PERIOD", "period harus today, 7d, 30d, atau all.")
	}
	stores := e.ownedIDs()
	if id := strings.TrimSpace(in.StoreID); id != "" {
		if _, ok := e.ownedName(id); !ok {
			return nil, failure("FORBIDDEN_NOT_OWNER", "Toko itu bukan milik pengguna.")
		}
		stores = []string{id}
	}
	return e.data.SalesSummary(ctx, stores, period)
}

func (e *executor) storeOrders(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID string   `json:"store_id"`
		Limit   *float64 `json:"limit"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	orders, err := e.data.StoreOrders(ctx, storeID, clampLimit(in.Limit, 10, 20))
	if err != nil {
		return nil, err
	}
	return map[string]any{"count": len(orders), "orders": orders}, nil
}

func (e *executor) myOrders(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Limit *float64 `json:"limit"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	orders, err := e.data.BuyerOrders(ctx, e.userID, clampLimit(in.Limit, 5, 20))
	if err != nil {
		return nil, err
	}
	return map[string]any{"count": len(orders), "orders": orders}, nil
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
		ImageURL:        product.ImageURL,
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
	Stock           *float64        `json:"stock"`
	UseAttached     bool            `json:"use_attached_photo"`
}

// apply menimpa field input dengan argumen yang diisi model. Warna dan motif
// tidak punya argumen manual — satu-satunya sumbernya foto terlampir.
func (in productArgs) apply(input *dashboard.ProductInput) error {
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
	return nil
}

func (e *executor) applyAttachment(input *dashboard.ProductInput) {
	a := e.attachment
	input.Appearance.PrimaryColor = a.PrimaryColor
	input.Appearance.SecondaryColor = a.SecondaryColor
	input.Appearance.TextureMode = a.TextureMode
	input.Appearance.PatternTexture = a.PatternTexture
	if strings.TrimSpace(a.ImageURL) != "" {
		photo := strings.TrimSpace(a.ImageURL)
		input.ImageURL = &photo
	}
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
	if in.Name == nil || in.Category == nil || in.Price == nil || in.Stock == nil || len(in.Sizes) == 0 || string(in.Sizes) == "null" {
		return nil, failure("MISSING_FIELDS", "Nama, kategori, harga, ukuran, dan stok wajib diisi. Tanyakan yang belum disebut pengguna.")
	}
	if e.attachment == nil {
		return nil, failure("MISSING_PHOTO", "Foto produk wajib ada. Minta pengguna mengirim foto produk lewat tombol foto (ikon gambar) di widget, lalu panggil create_product lagi pada pesan berfoto itu.")
	}
	input := dashboard.ProductInput{
		Appearance: dashboard.Appearance{PrimaryColor: "#8A8F98", SecondaryColor: "#6B7079", TextureMode: "plain"},
	}
	// Warna, motif, dan foto produk seluruhnya berasal dari foto terlampir.
	e.applyAttachment(&input)
	if err := in.apply(&input); err != nil {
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
	e.consumed = true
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
		ImageURL:        current.ImageURL,
		Appearance:      current.Appearance,
	}
	if in.UseAttached && e.attachment == nil {
		return nil, failure("NO_ATTACHMENT", "Tidak ada foto terlampir pada pesan ini. Minta pengguna mengirim foto baru dulu.")
	}
	if in.UseAttached {
		e.applyAttachment(&input)
	}
	if err := in.apply(&input); err != nil {
		return nil, err
	}
	if err := input.Normalize(); err != nil {
		return nil, err
	}
	product, err := e.products.UpdateProduct(ctx, current.StoreID, current.ID, input)
	if err != nil {
		return nil, err
	}
	// Foto baru dilepas dari lampiran hanya setelah perubahan benar-benar
	// tersimpan; bila gagal, pengguna tidak perlu mengunggah ulang.
	if in.UseAttached {
		e.consumed = true
	}
	name, _ := e.ownedName(product.StoreID)
	hit := toHit(product, name)
	e.addProductCards(hit)
	e.refresh(product.StoreID, product.Category)
	return map[string]any{"product": hit}, nil
}

func (e *executor) bulkUpdate(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Category    string   `json:"filter_category"`
		Keyword     string   `json:"filter_keyword"`
		SetPrice    *float64 `json:"set_price"`
		Discount    *float64 `json:"set_discount_percent"`
		StockDelta  *float64 `json:"adjust_stock_delta"`
		SetStock    *float64 `json:"set_stock"`
		SetCategory string   `json:"set_category"`
		StoreID     string   `json:"store_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if in.SetPrice == nil && in.Discount == nil && in.StockDelta == nil && in.SetStock == nil && in.SetCategory == "" {
		return nil, failure("NOTHING_TO_CHANGE", "Isi set_price, set_discount_percent, adjust_stock_delta, set_stock, atau set_category.")
	}
	if in.StockDelta != nil && in.SetStock != nil {
		return nil, failure("CONFLICTING_STOCK", "Pilih salah satu: adjust_stock_delta atau set_stock.")
	}
	category, err := validCategory(in.Category)
	if err != nil {
		return nil, err
	}
	newCategory, err := validCategory(in.SetCategory)
	if err != nil {
		return nil, err
	}
	var newPrice int
	if in.SetPrice != nil {
		newPrice, err = wholeNumber("set_price", *in.SetPrice)
		if err != nil {
			return nil, err
		}
		if newPrice <= 0 {
			return nil, failure("INVALID_PRICE", "set_price harus lebih dari 0.")
		}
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
			ImageURL: product.ImageURL, Appearance: product.Appearance,
		}
		if in.SetPrice != nil {
			input.Price = float64(newPrice)
		}
		if newCategory != "" {
			input.Category = newCategory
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
	focus := newCategory
	if focus == "" {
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
	e.pending = &PendingDelete{Kind: "product", ProductID: product.ID, ProductName: product.Name, StoreID: product.StoreID}
	return map[string]any{
		"status":  "awaiting_user_confirmation",
		"product": product.Name,
		"message": "Produk belum dihapus. Pengguna melihat tombol konfirmasi; minta mereka menekannya bila yakin.",
	}, nil
}

// bulkDelete mengumpulkan produk yang cocok dengan filter nama/kategori dan
// meminta konfirmasi massal. Penghapusan terjadi hanya setelah user menekan tombol.
func (e *executor) bulkDelete(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Keyword     string `json:"filter_keyword"`
		Category    string `json:"filter_category"`
		AllProducts bool   `json:"all_products"`
		StoreID     string `json:"store_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	keyword := strings.ToLower(strings.TrimSpace(in.Keyword))
	category, err := validCategory(in.Category)
	if err != nil {
		return nil, err
	}
	if keyword == "" && category == "" && !in.AllProducts {
		return nil, failure("MISSING_FILTER", "Isi filter_keyword (kata pada nama produk), filter_category, atau all_products=true untuk menghapus semua produk.")
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	products, err := e.products.ListProducts(ctx, storeID)
	if err != nil {
		return nil, err
	}
	matched := make([]PendingProduct, 0)
	for _, product := range products {
		if category != "" && product.Category != category {
			continue
		}
		if keyword != "" && !strings.Contains(strings.ToLower(product.Name), keyword) {
			continue
		}
		matched = append(matched, PendingProduct{ProductID: product.ID, ProductName: product.Name})
	}
	if len(matched) == 0 {
		return map[string]any{"matched": 0, "message": "Tidak ada produk yang cocok dengan filter."}, nil
	}
	if len(matched) > maxBulkProducts {
		return nil, failure("TOO_MANY_PRODUCTS", fmt.Sprintf("Filter mengenai %d produk; persempit filternya (maksimal %d).", len(matched), maxBulkProducts))
	}
	storeName, _ := e.ownedName(storeID)
	e.pending = &PendingDelete{Kind: "products", StoreID: storeID, StoreName: storeName, Products: matched}
	return map[string]any{
		"status":   "awaiting_user_confirmation",
		"matched":  len(matched),
		"products": matched,
		"message":  "Produk belum dihapus. Pengguna melihat daftar dan tombol konfirmasi; minta mereka menekannya bila yakin.",
	}, nil
}


