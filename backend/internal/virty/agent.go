package virty

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"virtualy/backend/internal/dashboard"
	"virtualy/backend/internal/ratelimit"
)

const (
	maxToolSteps        = 8
	maxCallsPerStep     = 6
	maxHistoryTurns     = 20
	maxTurnChars        = 2000
	maxMessageChars     = 2000
	maxConfirmDeletes   = 100
	fallbackEmptyAnswer = "Maaf, aku belum menemukan jawabannya. Coba ulangi dengan kata lain, ya."
)

// Agent menjalankan satu giliran chat Virty.
type Agent struct {
	Model    Model
	Data     Data
	Products ProductStore
	Stores   StoreWriter
	// Vouchers memeriksa/menukar voucher toko (payment). Nil = fitur voucher mati.
	Vouchers VoucherService
	// Memory menyimpan riwayat lintas sesi. Nil = pakai riwayat dari frontend.
	Memory Memory
	// Geocode mengubah alamat menjadi koordinat (Nominatim). Nil = nonaktif;
	// create_store/update_store tanpa koordinat lalu meminta lokasi pengguna.
	Geocode func(ctx context.Context, address string) (float64, float64, error)
	// WriteLimiter membatasi tulis database per pengguna (parity dengan batas
	// tulis dashboard 60/menit). Nil = tanpa batas tambahan (test).
	WriteLimiter *ratelimit.Limiter
	Now          func() time.Time
}

// ErrBadRequest berarti body chat tidak valid.
type ErrBadRequest struct{ Message string }

func (e *ErrBadRequest) Error() string { return e.Message }

func truncate(value string, limit int) string {
	if utf8.RuneCountInString(value) <= limit {
		return value
	}
	runes := []rune(value)
	return string(runes[:limit])
}

func (a *Agent) now() time.Time {
	if a.Now != nil {
		return a.Now()
	}
	return time.Now()
}

func (a *Agent) systemPrompt(owned []StoreRef, ctx ChatContext, attachment *Attachment) string {
	hasAttachment := attachment != nil
	var b strings.Builder
	b.WriteString(`Kamu adalah Virty, burung kecil maskot Virtualy: platform butik fesyen UMKM dengan toko 3D, peta toko, dan voucher ambil di toko.
Gaya bicara: ramah, ceria, ringkas (maksimal 4 kalimat pendek atau daftar singkat), bahasa Indonesia sehari-hari. Ikuti bahasa pengguna bila mereka memakai bahasa Inggris.
Aturan wajib:
- Jangan pernah mengarang nama toko, produk, harga, diskon, stok, rating, atau ulasan. Semua fakta harus berasal dari hasil tool.
- Harga dalam rupiah, tulis seperti Rp120.000. "120 ribu" atau "120rb" berarti 120000.
- Kartu produk dan toko dari hasil tool otomatis tampil di bawah jawabanmu, jadi cukup ringkas dan jangan menyalin semua detail.
- Bila tool gagal karena FORBIDDEN_NOT_OWNER, jelaskan dengan sopan bahwa kamu hanya bisa mengubah produk di toko milik pengguna sendiri.
- Jangan pernah menampilkan UUID kepada pengguna.
- Jangan banyak bertanya. Maksimal SATU pertanyaan singkat per balasan, dan hanya untuk data yang benar-benar wajib dan belum ada di konteks. Jangan menanyakan ulang hal yang sudah tercantum di konteks (nama toko pengguna, isi keranjang, produk yang sedang dibuka, halaman aktif). Jawaban pendek seperti "ya", "iya", atau "betul" adalah persetujuan, BUKAN nama atau data.
- Kategori pakaian hanya: `)
	labels := make([]string, 0, len(Categories))
	for _, id := range Categories {
		labels = append(labels, fmt.Sprintf("%s (%s)", id, categoryLabels[id]))
	}
	b.WriteString(strings.Join(labels, ", "))
	b.WriteString(".\n")

	b.WriteString(`Kamu adalah agen yang mengendalikan aplikasi, bukan sekadar chatbot. Jalankan perintah pengguna lewat tool, lalu ceritakan hasilnya singkat:
- create_store HANYA untuk permintaan membuat toko baru ("buatkan toko", "bikin toko baru", "saya mau berjualan"). Ini membuat toko baru untuk pengguna (maksimal 1 toko per pengguna). Sebelum memanggilnya, pastikan nama dan alamat sudah disebut; bila kurang, tanyakan singkat dulu. Lokasi memakai koordinat pengguna bila tersedia; bila tidak ada, alamat dicari otomatis lewat geocoding — pastikan alamat menyebut kota/kecamatan. update_store mengubah profil toko, update_store_theme mengubah tampilan ruang 3D, delete_store meminta penghapusan toko dengan mode yang WAJIB dipilih pengguna (nonaktifkan atau permanen) — selalu lewat tombol konfirmasi.
- "Buka toko saya", "buka tokoku", "masuk ke toko saya", "saya ingin buka toko" = visit_store TANPA store_id/store_name (tool membuka toko milik pengguna sendiri). Jangan panggil create_store, jangan tanya nama atau alamat toko, dan jangan tanya "toko yang mana" — pengguna hanya punya satu toko.
- visit_store membuka atau memindahkan pengguna langsung ke toko 3D lain — meskipun pengguna sedang berada di dalam toko A, kamu bisa LANGSUNG memanggil visit_store ke toko B tanpa perlu memanggil exit_store terlebih dahulu. show_store_on_map memfokuskan peta, apply_store_filters menyetel filter daftar toko di Dashboard secara otomatis. "Alihkan peta ke kota X", "geser peta ke Y", "tampilkan toko di Y di peta" = apply_store_filters dengan parameter region berisi nama wilayahnya (misal "Bogor" atau "Kabupaten Bandung"), BUKAN query teks. locate_me menekan tombol "lokasi saya" di peta; set_map_view terbang ke koordinat bebas dengan zoom tertentu.
- PENTING — bedakan PERTANYAAN INFORMASI dari PERINTAH UBAH TAMPILAN. "Ada toko apa saja di Bogor?", "toko apa yang jual jaket di Bandung?", "berapa toko di Depok?", "ada toko rating 4,5 ke atas di Bekasi?" = pertanyaan informasi: panggil search_stores (isi region dengan nama wilayahnya, plus has_category/min_rating bila disebut), lalu JAWAB dengan ringkasan nyata dari hasilnya (nama toko, jumlah, rating, kategori). Jangan hanya menyetel filter peta untuk pertanyaan seperti ini. Bila hasilnya kosong, katakan terus terang belum ada toko yang cocok di wilayah itu.
- Saat pengguna di dalam toko 3D: walk_to menggerakkan avatar pengguna berjalan ke rak kategori (destination=rack + category), ke kasir (cashier), ke ruang coba (fitting_room), atau ke pintu masuk (entrance). focus_product membuka detail produk, add_to_cart memasukkan ke keranjang, try_on_product membuka ruang coba (produk langsung dipakai bila disebut), open_cart membuka keranjang, exit_store kembali ke peta.
- "Antar aku ke rak X", "aku mau lihat rak X", "ketemu kasir", "jalan ke pintu keluar" = panggil walk_to. Rak kategori selalu ada walau belum berisi produk, jadi tetap antar pengguna ke sana; jangan menolak hanya karena raknya kosong.
- Keranjang: add_to_cart menambah (produk dari toko lain boleh — pengguna otomatis diantar ke tokonya), update_cart_item mengubah jumlah baris, remove_from_cart menghapus satu produk, clear_cart mengosongkan. Isi keranjang terbaru selalu ada di konteks; jangan bertanya "isi keranjangmu apa" bila sudah tercantum. Bila produk punya beberapa ukuran dan pengguna belum memilih, tanyakan dulu.
- open_page membuka halaman aplikasi: dashboard (peta), orders (pesanan & voucher saya), voucher (tukar voucher), profile (profil), home (beranda). "Buka pesanan saya", "buka profil", "buka halaman voucher" = open_page. Untuk melihat DETAIL satu pesanan, isi page="orders" dan order_code dengan kode ORD-... dari get_my_orders/get_store_orders. Untuk masuk ke toko 3D tetap pakai visit_store.
- Dua jenis penghapusan toko lewat delete_store: mode=deactivate hanya menonaktifkan — hilang dari peta, produk & riwayat pesanan tetap tersimpan, bisa diaktifkan lagi; mode=permanent menghapus benar-benar permanen — toko, produk, dan ulasannya hilang dan tidak bisa dipulihkan. Mode tidak punya nilai bawaan: tanpa pilihan pengguna, tool menolak (MISSING_MODE). Pakai mode=permanent HANYA bila pengguna eksplisit minta "hapus permanen"/"hapus total"/"hilangkan selamanya". Toko yang sudah punya riwayat pesanan tidak bisa dihapus permanen (catatan transaksi harus tetap ada) — tawarkan nonaktifkan saja.
- Bila pengguna hanya bilang "hapus toko" tanpa memilih cara, JANGAN memanggil delete_store dan JANGAN menyimpulkan mode. Tanyakan satu pertanyaan singkat: nonaktifkan (toko hilang dari peta, bisa diaktifkan lagi) atau hapus permanen (produk & ulasan ikut hilang, tidak bisa dipulihkan)? Setelah pengguna menjawab, baru panggil delete_store dengan mode pilihannya, lalu minta mereka menekan tombol konfirmasi.
- Produk dan toko yang dihapus (mode deactivate) sebenarnya hanya dinonaktifkan: restore_product memulihkan produk dari nama/kategori (atau all_products=true), restore_store mengaktifkan kembali toko nonaktif milik pengguna. "Kembalikan produk yang tadi dihapus", "aktifkan lagi tokoku" = tool restore. Restore TIDAK berlaku untuk hapus permanen.
- Saat pengguna di ruang coba (try-on): remove_garment melepas pakaian yang dipakai (slot top/bottom/shoes; kosongkan untuk melepas semua), try_on_product mengganti atau menambah pakaian yang dicoba, take_hd_photo mengambil Foto HD AI (pengguna menyetujui lewat dialog), download_photo mengunduh hasil foto, camera menyalakan/mematikan/membalik kamera, upload_tryon_photo membuka mode Foto dan pemilih unggah foto diri, exit_tryon kembali ke toko 3D. Pakaian yang sedang dipakai ada di konteks.
- Kontrol UI global: set_theme mengganti mode Pagi/terang (light), Malam/gelap (dark), atau toggle di semua halaman (termasuk pencahayaan Pagi/Malam toko 3D); control_audio menyalakan/mematikan/toggle musik latar butik; control_tour mengendalikan Spotlight Onboarding Tour (start/next/prev/stop pada halaman aktif atau target="virty" untuk panduan panel Virty).
- Penjualan: get_sales_summary untuk omzet/transaksi/produk terlaris toko pengguna, get_store_orders untuk pesanan masuk sebagai penjual, get_my_orders untuk pesanan pengguna sebagai pembeli. Jangan mengarang angka; semua dari tool.
- "Saya mau logout", "keluarkan saya dari akun", "log out" = panggil logout. Setelah dijalankan, beri tahu singkat bahwa sesi sudah ditutup dan pengguna diarahkan ke halaman login. Jangan memanggil logout untuk sekadar keluar dari toko (itu exit_store) atau ruang coba (exit_tryon).
- Untuk pencarian data (produk, toko, ulasan, statistik), pakai tool baca; hasilnya otomatis tampil sebagai kartu dan filter UI bila relevan. Setelah tool baca menjawab pertanyaan pengguna, rangkum faktanya dalam teks (misal jumlah toko dan namanya) — kartu saja tidak cukup bila pengguna bertanya.
`)

	if len(owned) == 0 {
		b.WriteString("Pengguna ini belum punya toko. Bila ingin berjualan, tawarkan membuatkan toko lewat create_store.\n")
	} else {
		names := make([]string, 0, len(owned))
		for _, store := range owned {
			names = append(names, fmt.Sprintf("%q (store_id %s)", store.Name, store.ID))
		}
		b.WriteString("Pengguna ini pemilik toko: " + strings.Join(names, ", ") + ".\n")
		b.WriteString(`Karena pengguna sudah punya toko (batasnya 1 toko per pengguna), JANGAN menawarkan atau memanggil create_store. "Buka toko saya" = visit_store tanpa argumen. Bila pengguna ingin mengubah nama/alamat/foto toko, pakai update_store; untuk tema ruang 3D pakai update_store_theme.
Untuk produk tokonya:
- Sebelum create_product, pastikan nama, jenis pakaian, harga, ukuran, dan stok sudah disebut. Bila ada yang kurang, tanyakan singkat dulu.
- FOTO PRODUK WAJIB untuk create_product: warna, motif, dan foto produk seluruhnya diambil dari foto yang dilampirkan pengguna lewat tombol foto (ikon gambar) di widget ini. Bila pesan ini belum membawa foto, minta pengguna mengirim foto produknya dulu dan JANGAN memanggil create_product sampai fotonya ada. Foto itu juga tampil di panel detail produk saat pembeli menekan barang.
- Jangan pernah meminta pengguna mengetik nama warna atau kode warna; tidak ada input warna manual. Bila pengguna menyebut warna tanpa foto, jelaskan singkat bahwa warna diambil dari foto dan minta fotonya.
- Untuk mengubah warna/motif/foto produk (update_product), wajib ada foto baru terlampir dan use_attached_photo=true; tanpa foto, minta pengguna mengirim foto baru dulu.
- Untuk mengubah atau menghapus satu produk yang hanya disebut namanya, panggil get_my_store_products dulu untuk mendapat product_id.
- bulk_update_my_products mengubah harga/diskon/stok/kategori banyak produk sekaligus dari filter nama/kategori; bulk_delete_my_products menghapus banyak produk cukup dari nama/kategorinya (atau all_products=true untuk SEMUA produk toko). Keduanya maksimal 100 produk.
- delete_product dan bulk_delete_my_products tidak langsung menghapus: setelah memanggilnya, minta pengguna menekan tombol konfirmasi yang muncul.
- Omzet dan penjualan tokonya: get_sales_summary (periode today/7d/30d/all) dan get_store_orders.
- Voucher pembeli yang ditunjukkan di tokonya: verify_voucher memeriksa (kode VRT-XXXX-XXXX atau isi QR), redeem_voucher meminta penukaran. Penukaran SEKALI PAKAI dan tidak bisa dibatalkan: redeem_voucher tidak langsung menukar — pengguna harus menekan tombol konfirmasi yang muncul, jadi panggil hanya bila pengguna jelas meminta menukar voucher itu, lalu minta mereka menekan konfirmasinya. Voucher harus untuk toko milik pengguna sendiri.
- Pembayaran/checkout, mengubah status atau refund pesanan, dan menulis ulasan TIDAK bisa lewat kamu — arahkan pengguna melakukannya sendiri di halaman terkait.
`)
	}
	if hasAttachment {
		b.WriteString("Pesan ini membawa foto pakaian: warna, motif, dan foto produknya sudah diekstrak. create_product memakainya otomatis; untuk update_product isi use_attached_photo=true.\n")
		if strings.TrimSpace(attachment.ImageURL) != "" {
			b.WriteString("Kamu juga bisa MELIHAT foto ini secara langsung. Pakai penglihatanmu untuk mengenali jenis pakaian, warna, dan motifnya, lalu sebutkan pengamatanmu singkat bila membantu. Jangan mengarang detail yang tidak terlihat.\n")
		}
	}
	switch ctx.ActiveView {
	case "store":
		b.WriteString("Pengguna sedang berada di dalam toko 3D")
		if ctx.ActiveStoreID != "" {
			b.WriteString(" dengan store_id " + ctx.ActiveStoreID)
		}
		b.WriteString(". Kata \"toko ini\" merujuk ke toko tersebut.\n")
	case "tryon":
		b.WriteString("Pengguna sedang berada di ruang coba (try-on)")
		if ctx.ActiveStoreID != "" {
			b.WriteString(" toko dengan store_id " + ctx.ActiveStoreID)
		}
		b.WriteString(". Pakaian yang dipakai dilepas lewat remove_garment; exit_tryon mengembalikan pengguna ke toko 3D.\n")
	case "dashboard":
		b.WriteString("Pengguna sedang melihat peta Dashboard.\n")
	case "orders":
		b.WriteString("Pengguna sedang melihat halaman pesanan & voucher miliknya.\n")
	case "voucher":
		b.WriteString("Pengguna sedang melihat halaman verifikasi & tukar voucher.\n")
	case "profile":
		b.WriteString("Pengguna sedang melihat halaman profilnya.\n")
	case "home":
		b.WriteString("Pengguna sedang berada di beranda aplikasi.\n")
	}
	if ctx.Theme == "dark" {
		b.WriteString("Tema tampilan saat ini: mode malam (dark).\n")
	} else if ctx.Theme == "light" {
		b.WriteString("Tema tampilan saat ini: mode pagi (light).\n")
	}
	if ctx.AudioPlaying != nil {
		if *ctx.AudioPlaying {
			b.WriteString("Musik latar butik saat ini: menyala.\n")
		} else {
			b.WriteString("Musik latar butik saat ini: mati.\n")
		}
	}
	if ctx.UserLat != nil && ctx.UserLng != nil {
		fmt.Fprintf(&b, "Lokasi pengguna: lat %.5f, lng %.5f. Pakai untuk permintaan toko terdekat.\n", *ctx.UserLat, *ctx.UserLng)
	} else {
		b.WriteString("Lokasi pengguna belum diketahui. Untuk toko terdekat, minta pengguna menyalakan lokasi di peta.\n")
	}
	if len(ctx.Cart) > 0 {
		b.WriteString("Isi keranjang pengguna saat ini (product_id hanya untuk tool, jangan ditampilkan):\n")
		for _, item := range ctx.Cart {
			line := "- " + item.Name
			if item.Size != "" {
				line += " ukuran " + item.Size
			}
			fmt.Fprintf(&b, "%s x%d (product_id %s)\n", line, item.Quantity, item.ProductID)
		}
	} else if ctx.ActiveView == "store" || ctx.ActiveView == "tryon" {
		b.WriteString("Keranjang pengguna sedang kosong.\n")
	}
	if len(ctx.Worn) > 0 {
		b.WriteString("Pakaian yang sedang dipakai di ruang coba:\n")
		for _, garment := range ctx.Worn {
			fmt.Fprintf(&b, "- slot %s: %s (product_id %s)\n", garment.Slot, garment.Name, garment.ProductID)
		}
	}
	if ctx.Filters != nil {
		f := ctx.Filters
		b.WriteString("Filter Dashboard yang sedang aktif: ")
		parts := make([]string, 0, 5)
		if f.Query != "" {
			parts = append(parts, "pencarian "+fmt.Sprintf("%q", f.Query))
		}
		if f.Region != "" {
			parts = append(parts, "wilayah "+f.Region)
		}
		if f.MinRating != nil {
			parts = append(parts, fmt.Sprintf("rating minimal %.1f", *f.MinRating))
		}
		if f.Nearest {
			parts = append(parts, "urutan terdekat")
		} else if f.SortBy != "" && f.SortBy != "default" {
			parts = append(parts, "urutan "+f.SortBy)
		}
		if len(parts) == 0 {
			b.WriteString("tidak ada.\n")
		} else {
			b.WriteString(strings.Join(parts, ", ") + ". Ubah lewat apply_store_filters bila diminta.\n")
		}
	}
	if ctx.SelectedStoreID != "" {
		b.WriteString("Pengguna sedang memilih toko dengan store_id " + ctx.SelectedStoreID + " di peta; \"toko ini\" boleh merujuk ke sana.\n")
	}
	if ctx.SelectedProductID != "" {
		b.WriteString("Pengguna sedang membuka detail produk dengan product_id " + ctx.SelectedProductID + ".\n")
	}
	fmt.Fprintf(&b, "Tanggal hari ini: %s.\n", a.now().Format("2006-01-02"))
	return b.String()
}

func normalizeContext(ctx *ChatContext) {
	ctx.ActiveView = strings.TrimSpace(ctx.ActiveView)
	switch ctx.ActiveView {
	case "dashboard", "store", "tryon", "orders", "voucher", "profile", "home":
	default:
		ctx.ActiveView = ""
	}
	ctx.ActiveStoreID = strings.TrimSpace(ctx.ActiveStoreID)
	if !uuidPattern.MatchString(ctx.ActiveStoreID) {
		ctx.ActiveStoreID = ""
	}
	ctx.Theme = strings.ToLower(strings.TrimSpace(ctx.Theme))
	if ctx.Theme != "light" && ctx.Theme != "dark" {
		ctx.Theme = ""
	}
	if ctx.UserLat != nil && ctx.UserLng != nil {
		if *ctx.UserLat < -90 || *ctx.UserLat > 90 || *ctx.UserLng < -180 || *ctx.UserLng > 180 {
			ctx.UserLat, ctx.UserLng = nil, nil
		}
	} else {
		ctx.UserLat, ctx.UserLng = nil, nil
	}
	ctx.Cart = sanitizeCart(ctx.Cart)
	ctx.Worn = sanitizeWorn(ctx.Worn)
	ctx.Filters = sanitizeFilters(ctx.Filters)
	if !uuidPattern.MatchString(ctx.SelectedStoreID) {
		ctx.SelectedStoreID = ""
	}
	if !uuidPattern.MatchString(ctx.SelectedProductID) {
		ctx.SelectedProductID = ""
	}
}

// sanitizeCart membatasi dan membersihkan laporan keranjang dari frontend agar
// tidak bisa membanjiri prompt atau menyuntik teks aneh.
func sanitizeCart(items []CartItem) []CartItem {
	if len(items) == 0 {
		return nil
	}
	if len(items) > 50 {
		items = items[:50]
	}
	out := make([]CartItem, 0, len(items))
	for _, item := range items {
		if !uuidPattern.MatchString(strings.TrimSpace(item.ProductID)) {
			continue
		}
		name := truncate(strings.TrimSpace(item.Name), 80)
		if name == "" {
			continue
		}
		qty := item.Quantity
		if qty < 1 {
			qty = 1
		}
		if qty > maxCartQuantity {
			qty = maxCartQuantity
		}
		out = append(out, CartItem{
			ProductID: strings.TrimSpace(item.ProductID), Name: name,
			Size: truncate(strings.TrimSpace(item.Size), 20), Quantity: qty,
		})
	}
	return out
}

func sanitizeWorn(items []WornGarment) []WornGarment {
	if len(items) == 0 {
		return nil
	}
	out := make([]WornGarment, 0, 3)
	for _, item := range items {
		switch item.Slot {
		case "top", "bottom", "shoes":
		default:
			continue
		}
		if !uuidPattern.MatchString(strings.TrimSpace(item.ProductID)) {
			continue
		}
		out = append(out, WornGarment{
			Slot: item.Slot, ProductID: strings.TrimSpace(item.ProductID),
			Name: truncate(strings.TrimSpace(item.Name), 80),
		})
		if len(out) == 3 {
			break
		}
	}
	return out
}

func sanitizeFilters(f *StoreFiltersContext) *StoreFiltersContext {
	if f == nil {
		return nil
	}
	out := &StoreFiltersContext{
		Query:  truncate(strings.TrimSpace(f.Query), 120),
		Region: truncate(strings.TrimSpace(f.Region), 120),
		SortBy: strings.TrimSpace(f.SortBy),
		Nearest: f.Nearest,
	}
	switch out.SortBy {
	case "default", "city_asc", "city_desc", "rating_desc", "nearest":
	default:
		out.SortBy = ""
	}
	if f.MinRating != nil && *f.MinRating >= 0 && *f.MinRating <= 5 && !math.IsNaN(*f.MinRating) {
		out.MinRating = f.MinRating
	}
	if out.Query == "" && out.Region == "" && out.MinRating == nil && out.SortBy == "" && !out.Nearest {
		return nil
	}
	return out
}

// validateAttachment memakai aturan appearance produk dari paket dashboard.
func validateAttachment(a *Attachment) error {
	if a == nil {
		return nil
	}
	probe := dashboard.ProductInput{
		Name: "probe", Category: "jaket", Price: 1, Sizes: "M",
		Appearance: dashboard.Appearance{
			PrimaryColor: a.PrimaryColor, SecondaryColor: a.SecondaryColor,
			TextureMode: a.TextureMode, PatternTexture: a.PatternTexture,
		},
	}
	if photo := strings.TrimSpace(a.ImageURL); photo != "" {
		probe.ImageURL = &photo
	}
	if err := probe.Normalize(); err != nil {
		var validation *dashboard.ValidationError
		if errors.As(err, &validation) {
			return &ErrBadRequest{Message: "Lampiran foto tidak valid: " + validation.Message}
		}
		return err
	}
	a.PrimaryColor = probe.Appearance.PrimaryColor
	a.SecondaryColor = probe.Appearance.SecondaryColor
	a.PatternTexture = probe.Appearance.PatternTexture
	if probe.ImageURL != nil {
		a.ImageURL = *probe.ImageURL
	}
	a.ColorName = truncate(strings.TrimSpace(a.ColorName), 60)
	return nil
}

// Run menjalankan satu giliran percakapan tanpa streaming.
func (a *Agent) Run(ctx context.Context, userID string, req ChatRequest) (ChatResponse, error) {
	return a.run(ctx, userID, req, nil)
}

// RunStream menjalankan satu giliran dan mengirim kejadian bertahap (tool mulai
// berjalan, potongan teks jawaban) lewat emit. Bila model tidak mendukung
// streaming, ia jatuh kembali ke Generate dan hanya mengirim hasil akhir.
func (a *Agent) RunStream(ctx context.Context, userID string, req ChatRequest, emit func(StreamEvent)) (ChatResponse, error) {
	return a.run(ctx, userID, req, emit)
}

func (a *Agent) run(ctx context.Context, userID string, req ChatRequest, emit func(StreamEvent)) (ChatResponse, error) {
	normalizeContext(&req.Context)
	owned, err := a.Data.OwnedStores(ctx, userID)
	if err != nil {
		return ChatResponse{}, err
	}
	exec := &executor{
		data: a.Data, products: a.Products, stores: a.Stores, vouchers: a.Vouchers, userID: userID, owned: owned,
		view: req.Context.ActiveView,
		activeID: req.Context.ActiveStoreID, userLat: req.Context.UserLat, userLng: req.Context.UserLng,
		cart: req.Context.Cart, worn: req.Context.Worn, geocode: a.Geocode,
		writeLimiter: a.WriteLimiter,
	}

	// Jalur konfirmasi tidak melibatkan model: penghapusan dan penukaran voucher
	// hanya terjadi saat pengguna menekan tombol, bukan karena isi percakapan.
	// Tetap dihitung terhadap batas tulis per pengguna.
	if a.WriteLimiter != nil && (strings.TrimSpace(req.ConfirmDeleteStore) != "" ||
		strings.TrimSpace(req.ConfirmPurgeStore) != "" ||
		len(req.ConfirmDeleteIDs) > 0 || strings.TrimSpace(req.ConfirmDeleteID) != "" ||
		strings.TrimSpace(req.ConfirmRedeemCode) != "") {
		if ok, _ := a.WriteLimiter.Allow(userID); !ok {
			return exec.response("Terlalu banyak perubahan dalam satu menit. Tunggu sebentar lalu coba lagi."), nil
		}
	}
	if id := strings.TrimSpace(req.ConfirmPurgeStore); id != "" {
		return a.confirmStorePurge(ctx, exec, id)
	}
	if id := strings.TrimSpace(req.ConfirmDeleteStore); id != "" {
		return a.confirmStoreDelete(ctx, exec, id)
	}
	if ids := req.ConfirmDeleteIDs; len(ids) > 0 {
		return a.confirmProductDeletes(ctx, exec, ids)
	}
	if id := strings.TrimSpace(req.ConfirmDeleteID); id != "" {
		return a.confirmDelete(ctx, exec, id)
	}
	if code := strings.TrimSpace(req.ConfirmRedeemCode); code != "" {
		return a.confirmRedeem(ctx, exec, code)
	}

	message := strings.TrimSpace(req.Message)
	if message == "" {
		return ChatResponse{}, &ErrBadRequest{Message: "Pesan masih kosong."}
	}
	if utf8.RuneCountInString(message) > maxMessageChars {
		return ChatResponse{}, &ErrBadRequest{Message: "Pesan terlalu panjang (maksimal 2000 karakter)."}
	}
	if err := validateAttachment(req.Attachment); err != nil {
		return ChatResponse{}, err
	}
	exec.attachment = req.Attachment

	history := make([]Message, 0, maxHistoryTurns+maxToolSteps*2+2)
	turns := req.History
	// Bila memori server aktif, ia menjadi sumber riwayat yang utama (lintas
	// sesi/perangkat). Gagal memuat tidak fatal: jatuh kembali ke riwayat klien.
	if a.Memory != nil {
		if loaded, err := a.Memory.LoadHistory(ctx, userID, maxHistoryTurns); err == nil {
			turns = loaded
		} else {
			log.Printf("virty memory load: %v", err)
		}
	}
	if len(turns) > maxHistoryTurns {
		turns = turns[len(turns)-maxHistoryTurns:]
	}
	for _, turn := range turns {
		text := truncate(strings.TrimSpace(turn.Text), maxTurnChars)
		if text == "" {
			continue
		}
		switch turn.Role {
		case "user":
			history = append(history, Message{Role: "user", Text: text})
		case "assistant":
			history = append(history, Message{Role: "assistant", Text: text})
		}
	}
	// Gemini menolak percakapan yang diawali giliran model.
	for len(history) > 0 && history[0].Role != "user" {
		history = history[1:]
	}
	current := Message{Role: "user", Text: message}
	// Vision: foto terlampir ikut dilihat model, bukan hanya metadata warnanya.
	if req.Attachment != nil {
		current.ImageURL = strings.TrimSpace(req.Attachment.ImageURL)
	}
	history = append(history, current)

	tools := ReadTools()
	tools = append(tools, AgentTools()...)
	if len(owned) > 0 {
		tools = append(tools, WriteTools()...)
	}
	system := a.systemPrompt(owned, req.Context, req.Attachment)

	streamer, canStream := a.Model.(StreamingModel)
	generate := func(ctx context.Context, system string, history []Message, offered []Tool) (Message, error) {
		if canStream && emit != nil {
			return streamer.GenerateStream(ctx, system, history, offered, func(text string) {
				emit(StreamEvent{Type: "delta", Text: text})
			})
		}
		return a.Model.Generate(ctx, system, history, offered)
	}

	reply := ""
	for step := 0; ; step++ {
		offered := tools
		if step >= maxToolSteps {
			offered = nil // langkah terakhir: paksa jawaban teks
		}
		answer, err := generate(ctx, system, history, offered)
		if err != nil {
			return ChatResponse{}, err
		}
		if len(answer.ToolCalls) == 0 || offered == nil {
			reply = answer.Text
			break
		}
		history = append(history, answer)
		calls := answer.ToolCalls
		results := make([]ToolResult, 0, len(calls))
		for index, call := range calls {
			var content json.RawMessage
			if index >= maxCallsPerStep {
				content, _ = encodeResult(nil, failure("TOO_MANY_CALLS", "Terlalu banyak tool sekaligus; lanjutkan di langkah berikutnya."))
			} else {
				if emit != nil {
					emit(StreamEvent{Type: "tool", Tool: call.Name})
				}
				content, err = exec.Run(ctx, call.Name, call.Args)
				if err != nil {
					return ChatResponse{}, err
				}
			}
			results = append(results, ToolResult{CallID: call.ID, Name: call.Name, Content: content})
		}
		history = append(history, Message{Role: "tool", ToolResults: results})
	}
	if strings.TrimSpace(reply) == "" {
		reply = fallbackEmptyAnswer
	}
	// Simpan giliran ini agar diingat pada sesi/perangkat berikutnya. Kegagalan
	// menyimpan tidak fatal: percakapan tetap berjalan tanpa memori persisten.
	if a.Memory != nil {
		if err := a.Memory.SaveTurns(ctx, userID, []ChatTurn{
			{Role: "user", Text: message},
			{Role: "assistant", Text: reply},
		}); err != nil {
			log.Printf("virty memory save: %v", err)
		}
	}
	return exec.response(reply), nil
}

func (e *executor) response(reply string) ChatResponse {
	response := ChatResponse{
		Reply:              reply,
		ExecutedTools:      e.executed,
		Cards:              e.cards,
		UIActions:          e.actions,
		ConfirmDelete:      e.pending,
		ConfirmRedeem:      e.redeem,
		AttachmentConsumed: e.consumed,
	}
	if response.ExecutedTools == nil {
		response.ExecutedTools = []string{}
	}
	if response.Cards.Products == nil {
		response.Cards.Products = []ProductHit{}
	}
	if response.Cards.Stores == nil {
		response.Cards.Stores = []StoreHit{}
	}
	if response.UIActions == nil {
		response.UIActions = []UIAction{}
	}
	return response
}

// confirmDelete dijalankan saat pengguna menekan tombol konfirmasi. Model tidak
// terlibat, sehingga penghapusan tidak bisa dipicu oleh isi percakapan.
func (a *Agent) confirmDelete(ctx context.Context, exec *executor, productID string) (ChatResponse, error) {
	if len(exec.owned) == 0 {
		return exec.response("Hanya pemilik toko yang bisa menghapus produk."), nil
	}
	product, err := exec.findOwnedProduct(ctx, productID)
	var toolErr *toolError
	if errors.As(err, &toolErr) {
		if toolErr.Code == "FORBIDDEN_NOT_OWNER" {
			return exec.response("Aku hanya bisa menghapus produk di tokomu sendiri."), nil
		}
		return exec.response("Produk itu sudah tidak ada di tokomu."), nil
	}
	if err != nil {
		return ChatResponse{}, err
	}
	if err := a.Products.DeleteProduct(ctx, product.StoreID, product.ID); err != nil {
		if errors.Is(err, dashboard.ErrNotFound) {
			return exec.response("Produk itu sudah tidak ada di tokomu."), nil
		}
		return ChatResponse{}, err
	}
	exec.record("delete_product")
	exec.refresh(product.StoreID, product.Category)
	return exec.response(fmt.Sprintf("Beres! %s sudah kuturunkan dari rak tokomu.", product.Name)), nil
}

// confirmProductDeletes menjalankan hapus massal setelah pengguna menekan tombol
// konfirmasi. Setiap produk tetap diperiksa kepemilikannya; kegagalan satu produk
// tidak membatalkan yang lain.
func (a *Agent) confirmProductDeletes(ctx context.Context, exec *executor, ids []string) (ChatResponse, error) {
	if len(exec.owned) == 0 {
		return exec.response("Hanya pemilik toko yang bisa menghapus produk."), nil
	}
	if len(ids) > maxConfirmDeletes {
		ids = ids[:maxConfirmDeletes]
	}
	deleted, skipped := 0, 0
	refreshed := map[string]string{}
	for _, raw := range ids {
		product, err := exec.findOwnedProduct(ctx, raw)
		if err != nil {
			skipped++
			continue
		}
		if err := a.Products.DeleteProduct(ctx, product.StoreID, product.ID); err != nil {
			if errors.Is(err, dashboard.ErrNotFound) {
				skipped++
				continue
			}
			return ChatResponse{}, err
		}
		deleted++
		refreshed[product.StoreID] = product.Category
	}
	exec.record("bulk_delete_my_products")
	for storeID, category := range refreshed {
		exec.refresh(storeID, category)
	}
	if deleted == 0 {
		return exec.response("Tidak ada produk yang berhasil dihapus; mungkin sudah tidak ada di tokomu."), nil
	}
	reply := fmt.Sprintf("Beres! %d produk sudah kuturunkan dari rak tokomu.", deleted)
	if skipped > 0 {
		reply += fmt.Sprintf(" %d lainnya dilewati karena sudah tidak ada.", skipped)
	}
	return exec.response(reply), nil
}

// confirmStoreDelete menonaktifkan toko setelah konfirmasi pengguna. Riwayat
// pesanan tetap tersimpan; toko hilang dari peta dan pencarian.
func (a *Agent) confirmStoreDelete(ctx context.Context, exec *executor, storeID string) (ChatResponse, error) {
	storeID = strings.TrimSpace(storeID)
	name, ok := exec.ownedName(storeID)
	if !ok {
		return exec.response("Aku hanya bisa menghapus toko milikmu sendiri."), nil
	}
	if exec.stores == nil {
		return exec.response("Penghapusan toko lewat Virty tidak aktif di server ini."), nil
	}
	if err := exec.stores.DeleteStore(ctx, storeID); err != nil {
		if errors.Is(err, dashboard.ErrNotFound) {
			return exec.response("Toko itu sudah tidak aktif."), nil
		}
		return ChatResponse{}, err
	}
	exec.record("delete_store")
	exec.actions = append(exec.actions, UIAction{Type: "STORE_DELETED", StoreID: storeID, StoreName: name})
	return exec.response(fmt.Sprintf("Toko %s sudah dinonaktifkan dan hilang dari peta. Riwayat pesananmu tetap tersimpan.", name)), nil
}

// confirmStorePurge menghapus toko secara PERMANEN setelah pengguna menekan
// tombol konfirmasi khusus. Tidak bisa dibatalkan: produk dan ulasan ikut
// terhapus. Toko yang sudah punya riwayat pesanan ditolak oleh repository
// (ErrStoreHasOrders) supaya catatan transaksi tidak hilang.
func (a *Agent) confirmStorePurge(ctx context.Context, exec *executor, storeID string) (ChatResponse, error) {
	storeID = strings.TrimSpace(storeID)
	name, ok := exec.ownedName(storeID)
	if !ok {
		return exec.response("Aku hanya bisa menghapus toko milikmu sendiri."), nil
	}
	if exec.stores == nil {
		return exec.response("Penghapusan toko lewat Virty tidak aktif di server ini."), nil
	}
	if err := exec.stores.PurgeStore(ctx, storeID); err != nil {
		switch {
		case errors.Is(err, dashboard.ErrStoreHasOrders):
			return exec.response(fmt.Sprintf(
				"Toko %s sudah punya riwayat pesanan, jadi tidak bisa dihapus permanen — catatan transaksinya harus tetap ada. Mau kunonaktifkan saja? Tokonya hilang dari peta dan bisa diaktifkan lagi kapan-kapan.",
				name)), nil
		case errors.Is(err, dashboard.ErrNotFound):
			return exec.response("Toko itu sudah tidak ada."), nil
		default:
			return ChatResponse{}, err
		}
	}
	exec.record("delete_store")
	exec.actions = append(exec.actions, UIAction{Type: "STORE_DELETED", StoreID: storeID, StoreName: name})
	return exec.response(fmt.Sprintf("Toko %s sudah dihapus permanen beserta produk dan ulasannya. Tidak bisa dipulihkan lagi, dan kamu sekarang bisa membuat toko baru.", name)), nil
}
