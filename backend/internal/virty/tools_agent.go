package virty

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"strings"

	"virtualy/backend/internal/dashboard"
)

// StoreWriter adalah operasi tulis toko dari repository dashboard. Virty
// memakai repository yang sama dengan tombol "Buat Toko" sehingga validasinya
// identik dan kepemilikan tercatat dari JWT, bukan dari argumen model.
type StoreWriter interface {
	CreateStore(ctx context.Context, ownerID string, input dashboard.StoreInput) (dashboard.Store, error)
	GetStore(ctx context.Context, storeID string) (dashboard.Store, error)
	UpdateStore(ctx context.Context, storeID string, input dashboard.StoreInput) (dashboard.Store, error)
	UpdateStoreTheme(ctx context.Context, storeID string, theme *dashboard.StoreTheme) (dashboard.Store, error)
	DeleteStore(ctx context.Context, storeID string) error
	// PurgeStore menghapus toko PERMANEN (hard delete). Repository menolak
	// dengan dashboard.ErrStoreHasOrders bila toko sudah punya riwayat pesanan.
	PurgeStore(ctx context.Context, storeID string) error
	// RestoreStore mengaktifkan kembali toko nonaktif milik ownerID (soft delete
	// dibatalkan). Kepemilikan diperiksa di SQL lewat owner_id, karena toko yang
	// sudah dinonaktifkan tidak muncul di daftar toko aktif pengguna.
	RestoreStore(ctx context.Context, ownerID string) (dashboard.Store, error)
}

const maxCartQuantity = 20 // sama dengan MAX_UNITS_PER_LINE di BoutiqueExperience.

// AgentTools tersedia untuk semua pengguna login: membuat toko dan
// mengendalikan UI (peta Dashboard, toko 3D, keranjang, ruang coba).
// Izin tulis produk tetap di WriteTools (khusus pemilik).
func AgentTools() []Tool {
	return []Tool{
		{
			Name:        "create_store",
			Description: "Buat toko baru milik pengguna. Setiap pengguna hanya boleh punya 1 toko. Wajib: nama dan alamat. Lokasi memakai koordinat pengguna bila tersedia; bila tidak ada, alamat dicari otomatis lewat geocoding — sebutkan kota/kecamatan pada alamat agar akurat. Field yang kurang harus dikonfirmasi ke pengguna sebelum memanggil tool ini.",
			Parameters: object(map[string]any{
				"name":         strParam("Nama toko, 2 sampai 120 karakter."),
				"address":      strParam("Alamat lengkap toko termasuk kota/kabupaten, maksimal 300 karakter."),
				"latitude":     numParam("Lintang lokasi toko. Kosongkan untuk memakai lokasi pengguna atau geocoding alamat."),
				"longitude":    numParam("Bujur lokasi toko. Kosongkan untuk memakai lokasi pengguna atau geocoding alamat."),
				"facade_color": strParam("Warna fasad bangunan format #RRGGBB. Opsional; otomatis dari nama bila kosong."),
			}, "name", "address"),
		},
		{
			Name:        "update_store",
			Description: "Ubah profil toko milik pengguna: nama, alamat, lokasi, warna fasad, atau foto toko. Isi hanya field yang ingin diubah. Alamat baru tanpa koordinat dicari otomatis lewat geocoding. Foto toko diambil dari foto terlampir bila use_attached_photo=true.",
			Parameters: object(map[string]any{
				"store_id":           strParam("UUID toko milik pengguna; kosongkan untuk toko yang sedang dibuka atau toko pertamanya."),
				"name":               strParam("Nama baru toko."),
				"address":            strParam("Alamat baru toko (sertakan kota/kabupaten)."),
				"latitude":           numParam("Lintang lokasi baru."),
				"longitude":          numParam("Bujur lokasi baru."),
				"facade_color":       strParam("Warna fasad baru format #RRGGBB."),
				"use_attached_photo": boolParam("true untuk memakai foto terlampir sebagai foto toko."),
			}),
		},
		{
			Name:        "update_store_theme",
			Description: "Ubah tampilan ruang 3D toko milik pengguna: preset, warna dinding/lantai/aksen/rak, jenis lantai, suasana lampu, pemandangan jendela, tagline, dan logo. Isi hanya yang ingin diubah; sisanya mempertahankan nilai sekarang. Logo diambil dari foto terlampir bila use_attached_photo=true.",
			Parameters: object(map[string]any{
				"store_id":           strParam("UUID toko milik pengguna; kosongkan untuk toko aktif/pertama."),
				"preset":             enumParam("Preset tema.", "butik", "sport", "minimalis", "streetwear", "nusantara"),
				"wall_color":         strParam("Warna dinding #RRGGBB."),
				"floor_color":        strParam("Warna lantai #RRGGBB."),
				"accent_color":       strParam("Warna aksen #RRGGBB."),
				"rack_color":         strParam("Warna rak #RRGGBB."),
				"floor_style":        enumParam("Jenis lantai.", "kayu", "beton", "marmer", "karpet"),
				"lighting":           enumParam("Suasana lampu.", "hangat", "netral", "dingin"),
				"window_view":        enumParam("Pemandangan jendela.", "alam", "kota"),
				"tagline":            strParam("Tagline toko, maksimal 60 karakter."),
				"use_attached_photo": boolParam("true untuk memakai foto terlampir sebagai logo toko."),
			}),
		},
		{
			Name:        "delete_store",
			Description: "Minta penghapusan toko milik pengguna. Parameter mode WAJIB dan harus dipilih pengguna lebih dulu: mode=deactivate hanya menonaktifkan (toko hilang dari peta, produk & riwayat pesanan tetap tersimpan, bisa dipulihkan lewat restore_store); mode=permanent menghapus PERMANEN (toko, produk, ulasan hilang, tidak bisa dipulihkan). Bila pengguna hanya bilang 'hapus toko' tanpa memilih, JANGAN panggil tool ini — tanyakan dulu: nonaktifkan (bisa dikembalikan) atau hapus permanen? Toko yang sudah punya pesanan tidak bisa dihapus permanen. Apa pun modenya, tidak langsung jalan: pengguna tetap melihat tombol konfirmasi.",
			Parameters: object(map[string]any{
				"store_id": strParam("UUID toko milik pengguna; kosongkan untuk toko aktif/pertama."),
				"mode":     enumParam("WAJIB. deactivate = nonaktifkan (bisa dipulihkan); permanent = hapus permanen tanpa bisa dipulihkan. Bila pengguna belum memilih, tanyakan dulu — jangan menebak.", "deactivate", "permanent"),
			}, "mode"),
		},
		{
			Name:        "restore_store",
			Description: "Aktifkan kembali toko milik pengguna yang sebelumnya dinonaktifkan (dihapus). Toko muncul lagi di peta beserta produknya. Pakai bila pengguna menyesal menghapus tokonya atau ingin mengaktifkannya lagi. Tidak perlu store_id — toko nonaktif milik pengguna dicari otomatis.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "visit_store",
			Description: "Buka atau pindah langsung ke toko 3D (bisa langsung dari toko lain tanpa perlu exit_store dulu). Tanpa store_id dan store_name, tool ini membuka toko milik pengguna sendiri — itulah yang dipakai untuk \"buka toko saya\". Jangan tanya nama toko bila pengguna menyebut tokonya sendiri.",
			Parameters: object(map[string]any{
				"store_id":   strParam("UUID toko. Kosongkan untuk toko milik pengguna sendiri."),
				"store_name": strParam("Nama toko tujuan bila UUID tidak diketahui."),
			}),
		},
		{
			Name:        "show_store_on_map",
			Description: "Fokuskan peta Dashboard ke pin sebuah toko tanpa masuk ke tokonya.",
			Parameters: object(map[string]any{
				"store_id":   strParam("UUID toko."),
				"store_name": strParam("Nama toko bila UUID tidak diketahui."),
			}),
		},
		{
			Name:        "apply_store_filters",
			Description: "Setel filter daftar toko dan tampilan peta di Dashboard secara otomatis (wilayah kabupaten/kota, pencarian, rating minimum, urutan). HANYA untuk perintah mengubah tampilan, misal 'alihkan peta ke kota X' atau 'filter toko di X' — WAJIB isi parameter region dengan nama wilayahnya, jangan menaruh nama kota di query. Untuk PERTANYAAN informasi seperti 'ada toko apa saja di X', pakai search_stores, bukan tool ini. clear=true untuk menghapus semua filter.",
			Parameters: object(map[string]any{
				"region":     strParam("Nama kabupaten/kota, misal \"Bogor\", \"Kota Bogor\", \"Kabupaten Bandung\". Memindahkan peta ke wilayah itu dan memfilter daftar toko."),
				"query":      strParam("Kata kunci nama/alamat toko untuk kolom pencarian. Bukan untuk nama kota/wilayah."),
				"min_rating": numParam("Rating minimum 0 sampai 5."),
				"sort_by":    enumParam("Urutan daftar toko.", "default", "city_asc", "city_desc", "rating_desc", "nearest"),
				"clear":      boolParam("true untuk menghapus semua filter dulu."),
			}),
		},
		{
			Name:        "locate_me",
			Description: "Tekan tombol 'lokasi saya' di peta Dashboard: minta lokasi perangkat pengguna, tampilkan dot-nya, dan terbangkan peta ke sana. Hanya saat pengguna di Dashboard.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "set_map_view",
			Description: "Terbangkan kamera peta Dashboard ke koordinat bebas dengan zoom/kemiringan tertentu. Untuk fokus ke pin toko pakai show_store_on_map; untuk pindah wilayah pakai apply_store_filters.",
			Parameters: object(map[string]any{
				"latitude":  numParam("Lintang tujuan."),
				"longitude": numParam("Bujur tujuan."),
				"zoom":      numParam("Tingkat zoom 3 sampai 20; bawaan 15."),
				"pitch":     numParam("Kemiringan kamera 0 sampai 70 derajat; bawaan 45."),
			}, "latitude", "longitude"),
		},
		{
			Name:        "focus_product",
			Description: "Arahkan kamera 3D ke rak kategori produk dan buka detailnya. Bila pengguna belum di toko itu, halaman akan berpindah ke tokonya.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk."),
			}, "product_id"),
		},
		{
			Name:        "walk_to",
			Description: "Gerakkan avatar pengguna berjalan di dalam toko 3D yang sedang dibuka: ke rak sebuah kategori (destination=rack, wajib isi category), ke meja kasir, ke ruang coba, atau ke pintu masuk. Rak tetap ada walau kosong — jangan menolak mengantar pengguna ke rak hanya karena belum ada produknya.",
			Parameters: object(map[string]any{
				"destination": enumParam("Tujuan berjalan.", "rack", "cashier", "fitting_room", "entrance"),
				"category":    categoryParam("Kategori rak yang dituju. Wajib bila destination=rack."),
			}, "destination"),
		},
		{
			Name:        "add_to_cart",
			Description: "Masukkan produk ke keranjang belanja. Bila produk ada di toko lain, pengguna otomatis diantar ke toko itu dulu. Bila produk punya beberapa ukuran dan pengguna belum memilih, tanyakan dulu. Isi keranjang saat ini ada di konteks percakapan.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk."),
				"size":       strParam("Ukuran yang dipilih pengguna, misalnya L atau 42."),
				"quantity":   numParam("Jumlah pcs, bawaan 1, maksimal 20."),
			}, "product_id"),
		},
		{
			Name:        "update_cart_item",
			Description: "Ubah jumlah satu baris keranjang (produk + ukuran) menjadi quantity yang diminta. quantity 0 sama dengan menghapus baris itu. Hanya saat pengguna di dalam toko atau ruang coba.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk di keranjang."),
				"size":       strParam("Ukuran baris keranjang yang diubah; kosongkan bila produk tanpa ukuran."),
				"quantity":   numParam("Jumlah baru (0 sampai 20)."),
			}, "product_id", "quantity"),
		},
		{
			Name:        "remove_from_cart",
			Description: "Hapus satu produk dari keranjang. Bila size diisi, hanya baris dengan ukuran itu yang dihapus; bila kosong, semua ukuran produk itu dihapus.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk yang dihapus dari keranjang."),
				"size":       strParam("Ukuran spesifik yang dihapus. Opsional."),
			}, "product_id"),
		},
		{
			Name:        "clear_cart",
			Description: "Kosongkan seluruh keranjang belanja di toko yang sedang dibuka.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "try_on_product",
			Description: "Buka ruang coba (try-on), atau ganti pakaian yang dicoba bila pengguna sudah di ruang coba. Bila product_id diisi, produk itu otomatis dimasukkan ke keranjang dan langsung dipakai; bila produk ada di toko lain, pengguna diantar ke toko itu dulu. Pakaian yang sedang dipakai ada di konteks percakapan.",
			Parameters: object(map[string]any{
				"product_id": strParam("UUID produk yang ingin dicoba. Kosongkan untuk sekadar membuka ruang coba."),
			}),
		},
		{
			Name:        "open_cart",
			Description: "Buka panel keranjang belanja di toko 3D yang sedang dibuka.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "exit_store",
			Description: "Keluar dari toko 3D dan kembali ke peta Dashboard.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "open_page",
			Description: "Buka halaman aplikasi: dashboard (peta toko), orders (pesanan & voucher saya), voucher (tukar voucher), profile (profil pengguna), home (beranda). Untuk masuk ke toko 3D pakai visit_store, bukan tool ini. Bila pengguna ingin melihat DETAIL satu pesanan tertentu, isi page=\"orders\" dan order_code dengan kode pesanan (ORD-...) dari get_my_orders/get_store_orders.",
			Parameters: object(map[string]any{
				"page":       enumParam("Halaman tujuan.", "dashboard", "orders", "voucher", "profile", "home"),
				"order_code": strParam("Kode pesanan (ORD-YYYYMMDD-XXXXXX) untuk membuka detail pesanan. Hanya berlaku bila page=\"orders\"."),
			}, "page"),
		},
		{
			Name:        "exit_tryon",
			Description: "Keluar dari ruang coba (try-on) dan kembali ke toko 3D yang sedang dibuka.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "remove_garment",
			Description: "Lepaskan pakaian yang sedang dipakai avatar di ruang coba (try-on). slot=top untuk atasan (kaos/kemeja/jaket), bottom untuk bawahan (celana/rok), shoes untuk sepatu. Kosongkan slot dan product_id untuk melepas semua. Hanya berlaku saat pengguna berada di ruang coba.",
			Parameters: object(map[string]any{
				"slot":       enumParam("Slot pakaian yang dilepas.", "top", "bottom", "shoes"),
				"product_id": strParam("UUID produk spesifik yang dilepas. Opsional; bila diisi, hanya produk itu yang dilepas."),
			}),
		},
		{
			Name:        "take_hd_photo",
			Description: "Ambil Foto HD try-on (AI merender pakaian yang sedang dipakai di foto pengguna). Hanya di ruang coba dan bila fitur Foto HD aktif. Pengguna akan melihat dialog persetujuan sebelum fotonya diproses — jelaskan itu singkat.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "download_photo",
			Description: "Unduh hasil foto try-on: Foto HD bila sudah ada, atau snapshot kamera biasa bila belum. Hanya di ruang coba.",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "camera",
			Description: "Kendalikan kamera ruang coba: on (nyalakan), off (matikan), flip (ganti kamera depan/belakang). Hanya di ruang coba.",
			Parameters: object(map[string]any{
				"operation": enumParam("Operasi kamera.", "on", "off", "flip"),
			}, "operation"),
		},
		{
			Name:        "set_theme",
			Description: "Ubah tema tampilan aplikasi antara mode pagi/terang (light) dan mode malam/gelap (dark), atau balik tema sekarang (toggle). Berlaku di semua halaman dan otomatis mengubah pencahayaan Pagi/Malam toko 3D.",
			Parameters: object(map[string]any{
				"mode": enumParam("Mode tema tujuan.", "light", "dark", "toggle"),
			}, "mode"),
		},
		{
			Name:        "control_audio",
			Description: "Kendalikan musik latar butik (audio lounge): on (nyalakan), off (matikan), atau toggle (balik status). Berlaku di semua halaman.",
			Parameters: object(map[string]any{
				"operation": enumParam("Operasi musik latar.", "on", "off", "toggle"),
			}, "operation"),
		},
		{
			Name:        "control_tour",
			Description: "Kendalikan panduan interaktif (Spotlight Onboarding Tour): start (mulai/putar ulang), next (langkah berikutnya), prev (langkah sebelumnya), atau stop (tutup/lewati panduan). Target bawaan adalah panduan halaman aktif (page), atau virty untuk panduan panel chat Virty.",
			Parameters: object(map[string]any{
				"operation": enumParam("Operasi panduan spotlight.", "start", "stop", "next", "prev"),
				"target":    enumParam("Panduan yang dikendalikan: page (halaman aktif, bawaan) atau virty (panel chat Virty).", "page", "virty"),
			}, "operation"),
		},
		{
			Name:        "upload_tryon_photo",
			Description: "Buka mode Photo Try-On dan pemilih file untuk mengunggah foto diri seluruh badan. Berlaku saat pengguna di ruang coba atau di dalam toko 3D (otomatis diarahkan ke mode Foto ruang coba).",
			Parameters:  object(map[string]any{}),
		},
		{
			Name:        "logout",
			Description: "Tutup sesi pengguna (log out) dan arahkan ke halaman login. Panggil HANYA bila pengguna jelas meminta keluar/log out/keluar dari akun. Setelah tool ini dijalankan, beri tahu pengguna bahwa sesinya sudah ditutup.",
			Parameters:  object(map[string]any{}),
		},
	}
}

// requireActiveStore menolak aksi keranjang/ruang coba bila pengguna tidak
// sedang berada di dalam toko 3D.
func (e *executor) requireActiveStore() (string, error) {
	if e.activeID == "" {
		return "", failure("NOT_IN_STORE", "Pengguna tidak sedang berada di dalam toko 3D. Kunjungi tokonya dulu lewat visit_store.")
	}
	return e.activeID, nil
}

// resolveStore mencari toko dari UUID atau nama, lalu menambahkan kartunya.
func (e *executor) resolveStore(ctx context.Context, storeID, storeName string) (StoreHit, error) {
	id, err := validStoreID(storeID)
	if err != nil {
		return StoreHit{}, err
	}
	name := strings.TrimSpace(storeName)
	if id == "" && name == "" {
		return StoreHit{}, failure("MISSING_STORE", "Isi store_id atau store_name.")
	}
	detail, err := e.data.StoreDetail(ctx, id, name)
	if err != nil {
		return StoreHit{}, err
	}
	e.addStoreCards(detail.Store)
	return detail.Store, nil
}

func (e *executor) createStore(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Name        string   `json:"name"`
		Address     string   `json:"address"`
		Latitude    *float64 `json:"latitude"`
		Longitude   *float64 `json:"longitude"`
		FacadeColor string   `json:"facade_color"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if strings.TrimSpace(in.Name) == "" || strings.TrimSpace(in.Address) == "" {
		return nil, failure("MISSING_FIELDS", "Nama dan alamat toko wajib diisi. Tanyakan yang belum disebut pengguna.")
	}
	if len(e.owned) >= 1 {
		return nil, failure("STORE_LIMIT", "Pengguna sudah punya toko \""+e.owned[0].Name+"\" dan batasnya 1 toko per pengguna. Jangan membuat toko baru: untuk \"buka toko\" panggil visit_store tanpa argumen, untuk mengubah profil pakai update_store.")
	}
	lat, lng := in.Latitude, in.Longitude
	if lat == nil || lng == nil {
		lat, lng = e.userLat, e.userLng
	}
	geocoded := false
	if lat == nil || lng == nil {
		if e.geocode != nil {
			if gLat, gLng, err := e.geocode(ctx, in.Address); err == nil {
				lat, lng = &gLat, &gLng
				geocoded = true
			}
		}
	}
	if lat == nil || lng == nil {
		return nil, failure("MISSING_LOCATION", "Lokasi toko belum ditemukan dari alamat. Minta pengguna menyalakan lokasi di peta Dashboard, atau menyebutkan kota/kecamatan tokonya dengan lebih spesifik.")
	}
	if e.stores == nil {
		return nil, failure("STORE_CREATION_UNAVAILABLE", "Pembuatan toko lewat Virty tidak aktif di server ini.")
	}
	input := dashboard.StoreInput{
		Name:        in.Name,
		Address:     in.Address,
		FacadeColor: in.FacadeColor,
		Location:    dashboard.GeoPoint{Type: "Point", Coordinates: [2]float64{*lng, *lat}},
	}
	if err := input.Normalize(); err != nil {
		return nil, err
	}
	store, err := e.stores.CreateStore(ctx, e.userID, input)
	if err != nil {
		return nil, err
	}
	hit := StoreHit{
		ID: store.ID, Name: store.Name, ImageURL: store.ImageURL, Address: store.Address,
		Latitude: store.Latitude, Longitude: store.Longitude,
		RatingAvg: store.RatingAvg, RatingCount: store.RatingCount,
	}
	e.addStoreCards(hit)
	// Toko baru langsung diakui sebagai milik pengguna pada giliran yang sama,
	// jadi create_product bisa menyusul tanpa menunggu pesan berikutnya.
	e.owned = append(e.owned, StoreRef{ID: store.ID, Name: store.Name})
	e.actions = append(e.actions, UIAction{
		Type: "STORE_CREATED", StoreID: store.ID, StoreName: store.Name,
		Latitude: &store.Latitude, Longitude: &store.Longitude,
	})
	message := "Toko dibuat dan langsung tampil di peta Dashboard."
	if geocoded {
		message += " Lokasi ditentukan otomatis dari alamat; minta pengguna memeriksa pinnya di peta."
	}
	return map[string]any{"store": hit, "geocoded": geocoded, "message": message}, nil
}

// updateStore mengubah profil toko milik pengguna. Field kosong mempertahankan
// nilai lama; alamat baru tanpa koordinat dicari lewat geocoding.
func (e *executor) updateStore(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID     string   `json:"store_id"`
		Name        *string  `json:"name"`
		Address     *string  `json:"address"`
		Latitude    *float64 `json:"latitude"`
		Longitude   *float64 `json:"longitude"`
		FacadeColor *string  `json:"facade_color"`
		UseAttached bool     `json:"use_attached_photo"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	if e.stores == nil {
		return nil, failure("STORE_WRITE_UNAVAILABLE", "Perubahan toko lewat Virty tidak aktif di server ini.")
	}
	current, err := e.stores.GetStore(ctx, storeID)
	if err != nil {
		return nil, err
	}
	update := dashboard.StoreUpdateInput{
		Name: in.Name, Address: in.Address, FacadeColor: in.FacadeColor,
	}
	if in.Latitude != nil && in.Longitude != nil {
		update.Location = &dashboard.GeoPoint{Type: "Point", Coordinates: [2]float64{*in.Longitude, *in.Latitude}}
	} else if in.Address != nil && strings.TrimSpace(*in.Address) != current.Address && e.geocode != nil {
		if lat, lng, err := e.geocode(ctx, *in.Address); err == nil {
			update.Location = &dashboard.GeoPoint{Type: "Point", Coordinates: [2]float64{lng, lat}}
		}
	}
	if in.UseAttached {
		if e.attachment == nil || strings.TrimSpace(e.attachment.ImageURL) == "" {
			return nil, failure("NO_ATTACHMENT", "Tidak ada foto terlampir. Minta pengguna mengirim foto toko lewat tombol foto dulu.")
		}
		photo := strings.TrimSpace(e.attachment.ImageURL)
		update.ImageURL = &photo
	}
	merged, err := update.Merge(current)
	if err != nil {
		return nil, err
	}
	store, err := e.stores.UpdateStore(ctx, storeID, merged)
	if err != nil {
		return nil, err
	}
	if in.UseAttached {
		e.consumed = true
	}
	hit := StoreHit{
		ID: store.ID, Name: store.Name, ImageURL: store.ImageURL, Address: store.Address,
		Latitude: store.Latitude, Longitude: store.Longitude,
		RatingAvg: store.RatingAvg, RatingCount: store.RatingCount,
	}
	e.addStoreCards(hit)
	e.actions = append(e.actions, UIAction{
		Type: "STORE_UPDATED", StoreID: store.ID, StoreName: store.Name,
		Latitude: &store.Latitude, Longitude: &store.Longitude,
	})
	return map[string]any{"store": hit}, nil
}

// themeDefaults sama dengan THEME_PRESETS di frontend/src/store3d/store-theme.ts.
var themeDefaults = map[string]dashboard.StoreTheme{
	"butik":      {Preset: "butik", WallColor: "#F6F3EC", FloorStyle: "kayu", FloorColor: "#E2D2B8", AccentColor: "#4169E1", RackColor: "#232629", Lighting: "hangat", WindowView: "alam"},
	"sport":      {Preset: "sport", WallColor: "#EEF1F5", FloorStyle: "beton", FloorColor: "#A7AFB8", AccentColor: "#E4572E", RackColor: "#1B1F24", Lighting: "dingin", WindowView: "kota"},
	"minimalis":  {Preset: "minimalis", WallColor: "#FFFFFF", FloorStyle: "marmer", FloorColor: "#F2F2EF", AccentColor: "#1D3557", RackColor: "#C9CED6", Lighting: "netral", WindowView: "alam"},
	"streetwear": {Preset: "streetwear", WallColor: "#2B2F36", FloorStyle: "beton", FloorColor: "#6B7078", AccentColor: "#F2C94C", RackColor: "#111315", Lighting: "netral", WindowView: "kota"},
	"nusantara":  {Preset: "nusantara", WallColor: "#F3E9D8", FloorStyle: "kayu", FloorColor: "#B98C5E", AccentColor: "#8B3A2B", RackColor: "#5A3A22", Lighting: "hangat", WindowView: "alam"},
}

// updateStoreTheme menggabungkan field yang diminta dengan tema sekarang (atau
// bawaan preset bila toko belum punya tema), lalu menyimpan lewat repository.
func (e *executor) updateStoreTheme(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID     string  `json:"store_id"`
		Preset      string  `json:"preset"`
		WallColor   string  `json:"wall_color"`
		FloorColor  string  `json:"floor_color"`
		AccentColor string  `json:"accent_color"`
		RackColor   string  `json:"rack_color"`
		FloorStyle  string  `json:"floor_style"`
		Lighting    string  `json:"lighting"`
		WindowView  string  `json:"window_view"`
		Tagline     *string `json:"tagline"`
		UseAttached bool    `json:"use_attached_photo"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	if e.stores == nil {
		return nil, failure("STORE_WRITE_UNAVAILABLE", "Perubahan toko lewat Virty tidak aktif di server ini.")
	}
	current, err := e.stores.GetStore(ctx, storeID)
	if err != nil {
		return nil, err
	}
	preset := strings.ToLower(strings.TrimSpace(in.Preset))
	if preset != "" {
		if _, ok := themeDefaults[preset]; !ok {
			return nil, failure("INVALID_PRESET", "preset harus butik, sport, minimalis, streetwear, atau nusantara.")
		}
	}
	var theme dashboard.StoreTheme
	switch {
	case preset != "":
		theme = themeDefaults[preset]
		if current.Theme != nil {
			theme.LogoURL = current.Theme.LogoURL
			theme.Tagline = current.Theme.Tagline
		}
	case current.Theme != nil:
		theme = *current.Theme
	default:
		theme = themeDefaults["butik"]
	}
	if in.WallColor != "" {
		theme.WallColor = in.WallColor
	}
	if in.FloorColor != "" {
		theme.FloorColor = in.FloorColor
	}
	if in.AccentColor != "" {
		theme.AccentColor = in.AccentColor
	}
	if in.RackColor != "" {
		theme.RackColor = in.RackColor
	}
	if in.FloorStyle != "" {
		theme.FloorStyle = in.FloorStyle
	}
	if in.Lighting != "" {
		theme.Lighting = in.Lighting
	}
	if in.WindowView != "" {
		theme.WindowView = in.WindowView
	}
	if in.Tagline != nil {
		theme.Tagline = *in.Tagline
	}
	if in.UseAttached {
		if e.attachment == nil || strings.TrimSpace(e.attachment.ImageURL) == "" {
			return nil, failure("NO_ATTACHMENT", "Tidak ada foto terlampir. Minta pengguna mengirim logo lewat tombol foto dulu.")
		}
		logo := strings.TrimSpace(e.attachment.ImageURL)
		theme.LogoURL = &logo
	}
	if err := theme.Normalize(); err != nil {
		return nil, err
	}
	store, err := e.stores.UpdateStoreTheme(ctx, storeID, &theme)
	if err != nil {
		return nil, err
	}
	if in.UseAttached {
		e.consumed = true
	}
	e.actions = append(e.actions, UIAction{Type: "STORE_UPDATED", StoreID: store.ID, StoreName: store.Name})
	return map[string]any{"theme": theme, "store": store.Name}, nil
}

// deleteStore tidak langsung menghapus: pengguna harus menekan konfirmasi.
// mode=permanent menyiapkan konfirmasi hapus permanen (kind "store_purge").
func (e *executor) deleteStore(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID string `json:"store_id"`
		Mode    string `json:"mode"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	// Mode WAJIB dipilih pengguna. Tanpa ini model bisa menebak "hapus" =
	// nonaktifkan (atau sebaliknya) padahal pengguna belum memutuskan; jadi
	// tool menolak dan memaksa satu pertanyaan klarifikasi lebih dulu.
	if mode == "" {
		return nil, failure("MISSING_MODE", "Belum jelas: nonaktifkan (bisa dipulihkan) atau hapus permanen? Tanyakan dulu ke pengguna, jangan menyimpulkan sendiri, lalu panggil lagi dengan mode pilihannya.")
	}
	if mode != "deactivate" && mode != "permanent" {
		return nil, failure("INVALID_MODE", "mode harus deactivate atau permanent.")
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	name, _ := e.ownedName(storeID)
	if mode == "permanent" {
		e.pending = &PendingDelete{Kind: "store_purge", StoreID: storeID, StoreName: name}
		return map[string]any{
			"status":    "awaiting_user_confirmation",
			"store":     name,
			"permanent": true,
			"message":   "Toko belum dihapus. Pengguna melihat tombol konfirmasi HAPUS PERMANEN; ingatkan bahwa produk & ulasannya ikut hilang dan tidak bisa dipulihkan.",
		}, nil
	}
	e.pending = &PendingDelete{Kind: "store", StoreID: storeID, StoreName: name}
	return map[string]any{
		"status":  "awaiting_user_confirmation",
		"store":   name,
		"message": "Toko belum dihapus. Pengguna melihat tombol konfirmasi; minta mereka menekannya bila yakin.",
	}, nil
}

// restoreStore mengaktifkan kembali toko nonaktif milik pengguna. Kepemilikan
// ditegakkan di SQL (owner_id), jadi tidak perlu toko ada di daftar aktif.
func (e *executor) restoreStore(ctx context.Context, _ json.RawMessage) (any, error) {
	if e.stores == nil {
		return nil, failure("STORE_WRITE_UNAVAILABLE", "Pemulihan toko lewat Virty tidak aktif di server ini.")
	}
	store, err := e.stores.RestoreStore(ctx, e.userID)
	if err != nil {
		if errors.Is(err, dashboard.ErrNotFound) {
			return nil, failure("NO_INACTIVE_STORE", "Tidak ada toko nonaktif milik pengguna yang bisa dipulihkan.")
		}
		return nil, err
	}
	hit := StoreHit{
		ID: store.ID, Name: store.Name, ImageURL: store.ImageURL, Address: store.Address,
		Latitude: store.Latitude, Longitude: store.Longitude,
		RatingAvg: store.RatingAvg, RatingCount: store.RatingCount,
	}
	e.addStoreCards(hit)
	// Toko yang pulih langsung diakui sebagai milik pengguna pada giliran yang sama.
	e.owned = append(e.owned, StoreRef{ID: store.ID, Name: store.Name})
	e.actions = append(e.actions, UIAction{
		Type: "STORE_CREATED", StoreID: store.ID, StoreName: store.Name,
		Latitude: &store.Latitude, Longitude: &store.Longitude,
	})
	return map[string]any{"store": hit, "message": "Toko diaktifkan kembali dan tampil lagi di peta."}, nil
}

// restoreProduct memulihkan produk nonaktif di toko milik pengguna berdasarkan
// nama/kategori (atau semua). Penghapusan produk bersifat soft delete, jadi ini
// membatalkannya. Toko harus aktif dan milik pengguna.
func (e *executor) restoreProduct(ctx context.Context, args json.RawMessage) (any, error) {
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
		return nil, failure("MISSING_FILTER", "Isi filter_keyword, filter_category, atau all_products=true untuk memulihkan produk.")
	}
	storeID, err := e.targetStore(in.StoreID)
	if err != nil {
		return nil, err
	}
	restored, err := e.products.RestoreProducts(ctx, storeID, keyword, category)
	if err != nil {
		return nil, err
	}
	storeName, _ := e.ownedName(storeID)
	hits := make([]ProductHit, 0, len(restored))
	for _, product := range restored {
		hits = append(hits, toHit(product, storeName))
	}
	e.addProductCards(hits...)
	if len(restored) > 0 {
		e.refresh(storeID, category)
	}
	return map[string]any{"restored": len(restored), "products": hits}, nil
}

func (e *executor) visitStore(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID   string `json:"store_id"`
		StoreName string `json:"store_name"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	// "Buka toko saya" / "masuk ke tokoku" tidak menyebut nama toko. Kalau
	// pengguna punya toko, buka tokonya sendiri alih-alih memaksa model
	// menanyakan nama toko lebih dulu.
	if strings.TrimSpace(in.StoreID) == "" && strings.TrimSpace(in.StoreName) == "" {
		if len(e.owned) == 0 {
			return nil, failure("NO_STORE", "Pengguna tidak punya toko aktif. \"Toko saya\" bisa merujuk ke toko yang pernah dinonaktifkan: tawarkan restore_store untuk mengaktifkannya lagi, atau create_store bila pengguna ingin mulai berjualan.")
		}
		in.StoreID = e.owned[0].ID
	}
	store, err := e.resolveStore(ctx, in.StoreID, in.StoreName)
	if err != nil {
		return nil, err
	}
	if store.ID == e.activeID && e.view == "store" {
		return map[string]any{"status": "already_in_store", "store": store.Name}, nil
	}
	status := "opening_store"
	if e.view == "store" && e.activeID != "" {
		status = "switching_store"
	}
	e.actions = append(e.actions, UIAction{Type: "VISIT_STORE", StoreID: store.ID, StoreName: store.Name})
	return map[string]any{"status": status, "store": store.Name}, nil
}

func (e *executor) showStoreOnMap(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		StoreID   string `json:"store_id"`
		StoreName string `json:"store_name"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	store, err := e.resolveStore(ctx, in.StoreID, in.StoreName)
	if err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{
		Type: "SHOW_STORE_ON_MAP", StoreID: store.ID, StoreName: store.Name,
		Latitude: &store.Latitude, Longitude: &store.Longitude,
	})
	return map[string]any{"status": "focusing_map", "store": store.Name}, nil
}

func (e *executor) applyStoreFilters(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Query     string   `json:"query"`
		Region    string   `json:"region"`
		MinRating *float64 `json:"min_rating"`
		SortBy    string   `json:"sort_by"`
		Clear     bool     `json:"clear"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if in.MinRating != nil && (*in.MinRating < 0 || *in.MinRating > 5 || math.IsNaN(*in.MinRating)) {
		return nil, failure("INVALID_RATING", "min_rating harus 0 sampai 5.")
	}
	action := UIAction{
		Type: "APPLY_STORE_FILTERS", Query: strings.TrimSpace(in.Query),
		Region: strings.TrimSpace(in.Region),
		MinRating: in.MinRating, Clear: in.Clear,
	}
	switch in.SortBy {
	case "", "default", "city_asc", "city_desc", "rating_desc":
		action.SortBy = in.SortBy
	case "nearest":
		action.Nearest = true
	default:
		return nil, failure("INVALID_SORT", "sort_by tidak dikenal.")
	}
	e.actions = append(e.actions, action)
	return map[string]any{"status": "filters_applied", "region": action.Region}, nil
}

func (e *executor) locateMe(_ context.Context, _ json.RawMessage) (any, error) {
	if e.view != "dashboard" {
		return nil, failure("NOT_ON_DASHBOARD", "Tombol lokasi saya hanya ada di peta Dashboard. Buka Dashboard dulu lewat open_page.")
	}
	e.actions = append(e.actions, UIAction{Type: "LOCATE_ME"})
	return map[string]any{"status": "locating_user"}, nil
}

func (e *executor) setMapView(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Latitude  float64  `json:"latitude"`
		Longitude float64  `json:"longitude"`
		Zoom      *float64 `json:"zoom"`
		Pitch     *float64 `json:"pitch"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if e.view != "dashboard" {
		return nil, failure("NOT_ON_DASHBOARD", "Peta hanya ada di Dashboard. Buka Dashboard dulu lewat open_page.")
	}
	if in.Latitude < -90 || in.Latitude > 90 || in.Longitude < -180 || in.Longitude > 180 ||
		math.IsNaN(in.Latitude) || math.IsNaN(in.Longitude) {
		return nil, failure("INVALID_LOCATION", "Koordinat di luar jangkauan.")
	}
	zoom, pitch := 15.0, 45.0
	if in.Zoom != nil && !math.IsNaN(*in.Zoom) {
		zoom = math.Min(20, math.Max(3, *in.Zoom))
	}
	if in.Pitch != nil && !math.IsNaN(*in.Pitch) {
		pitch = math.Min(70, math.Max(0, *in.Pitch))
	}
	e.actions = append(e.actions, UIAction{
		Type: "SET_MAP_VIEW", Latitude: &in.Latitude, Longitude: &in.Longitude,
		Zoom: &zoom, Pitch: &pitch,
	})
	return map[string]any{"status": "moving_map", "latitude": in.Latitude, "longitude": in.Longitude}, nil
}

// lookupProduct mengambil satu produk apa adanya (termasuk stok 0).
func (e *executor) lookupProduct(ctx context.Context, productID string) (ProductHit, error) {
	id := strings.TrimSpace(productID)
	if !uuidPattern.MatchString(id) {
		return ProductHit{}, failure("INVALID_PRODUCT_ID", "product_id harus UUID. Cari dulu lewat search_products.")
	}
	hits, err := e.data.SearchProducts(ctx, ProductFilter{ID: id, Limit: 1})
	if err != nil {
		return ProductHit{}, err
	}
	if len(hits) == 0 {
		return ProductHit{}, failure("NOT_FOUND", "Produk tidak ditemukan.")
	}
	return hits[0], nil
}

func (e *executor) focusProduct(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string `json:"product_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	product, err := e.lookupProduct(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	e.addProductCards(product)
	e.actions = append(e.actions, UIAction{
		Type: "FOCUS_PRODUCT", StoreID: product.StoreID, StoreName: product.StoreName,
		FocusCategory: product.Category, ProductID: product.ID, ProductName: product.Name,
	})
	return map[string]any{"status": "focusing_product", "product": product.Name, "store": product.StoreName}, nil
}

func (e *executor) walkTo(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Destination string `json:"destination"`
		Category    string `json:"category"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	activeID, err := e.requireActiveStore()
	if err != nil {
		return nil, err
	}
	action := UIAction{Type: "WALK_TO", StoreID: activeID, Destination: strings.TrimSpace(in.Destination)}
	switch action.Destination {
	case "rack":
		category, err := validCategory(in.Category)
		if err != nil {
			return nil, err
		}
		if category == "" {
			return nil, failure("MISSING_CATEGORY", "destination=rack butuh category. Tanyakan pengguna mau ke rak apa, atau pilih dari kategori yang ada.")
		}
		action.FocusCategory = category
	case "cashier", "fitting_room", "entrance":
	default:
		return nil, failure("INVALID_DESTINATION", "destination harus rack, cashier, fitting_room, atau entrance.")
	}
	e.actions = append(e.actions, action)
	return map[string]any{"status": "walking", "destination": action.Destination, "category": action.FocusCategory}, nil
}

// cartProduct memvalidasi produk untuk aksi keranjang/ruang coba. Produk dari
// toko lain tetap boleh: frontend mengantar pengguna ke toko itu dulu sebelum
// aksi keranjang dijalankan (antrean aksi lintas halaman).
func (e *executor) cartProduct(ctx context.Context, productID string) (ProductHit, error) {
	product, err := e.lookupProduct(ctx, productID)
	if err != nil {
		return ProductHit{}, err
	}
	if product.Stock <= 0 {
		return ProductHit{}, failure("OUT_OF_STOCK", product.Name+" sedang habis stoknya.")
	}
	return product, nil
}

// matchSize memvalidasi pilihan ukuran terhadap ukuran produk (sama seperti
// aturan add_to_cart): multi-ukuran wajib disebut, satu ukuran otomatis.
func matchSize(product ProductHit, size string) (string, error) {
	size = strings.TrimSpace(size)
	if len(product.Sizes) > 1 {
		if size == "" {
			return "", failure("MISSING_SIZE", "Produk ini punya ukuran: "+strings.Join(product.Sizes, ", ")+". Tanyakan pengguna mau ukuran mana.")
		}
		for _, option := range product.Sizes {
			if strings.EqualFold(option, size) {
				return option, nil
			}
		}
		return "", failure("INVALID_SIZE", "Ukuran "+size+" tidak tersedia. Pilihan: "+strings.Join(product.Sizes, ", ")+".")
	}
	if len(product.Sizes) == 1 {
		return product.Sizes[0], nil
	}
	return "", nil
}

func (e *executor) addToCart(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string   `json:"product_id"`
		Size      string   `json:"size"`
		Quantity  *float64 `json:"quantity"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	product, err := e.cartProduct(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	size, err := matchSize(product, in.Size)
	if err != nil {
		return nil, err
	}
	quantity := clampLimit(in.Quantity, 1, maxCartQuantity)
	if quantity > product.Stock {
		quantity = product.Stock
	}
	e.addProductCards(product)
	e.actions = append(e.actions, UIAction{
		Type: "ADD_TO_CART", StoreID: product.StoreID, StoreName: product.StoreName,
		FocusCategory: product.Category, ProductID: product.ID, ProductName: product.Name,
		Size: size, Quantity: quantity,
	})
	return map[string]any{
		"status": "added_to_cart", "product": product.Name, "size": size, "quantity": quantity,
	}, nil
}

// cartMutation menolak aksi keranjang bila pengguna tidak di toko/ruang coba.
func (e *executor) cartMutation(ctx context.Context, productID string) (ProductHit, string, error) {
	activeID, err := e.requireActiveStore()
	if err != nil {
		return ProductHit{}, "", err
	}
	product, err := e.lookupProduct(ctx, productID)
	if err != nil {
		return ProductHit{}, "", err
	}
	if product.StoreID != activeID {
		return ProductHit{}, "", failure("WRONG_STORE", "Produk itu tidak ada di keranjang toko yang sedang dibuka.")
	}
	return product, activeID, nil
}

func (e *executor) updateCartItem(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string   `json:"product_id"`
		Size      string   `json:"size"`
		Quantity  *float64 `json:"quantity"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if in.Quantity == nil || math.IsNaN(*in.Quantity) || *in.Quantity < 0 || *in.Quantity > float64(maxCartQuantity) {
		return nil, failure("INVALID_QUANTITY", "quantity harus 0 sampai 20.")
	}
	product, activeID, err := e.cartMutation(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	size, err := matchSize(product, in.Size)
	if err != nil {
		return nil, err
	}
	quantity := int(math.Floor(*in.Quantity))
	if quantity > product.Stock {
		quantity = product.Stock
	}
	e.actions = append(e.actions, UIAction{
		Type: "UPDATE_CART", StoreID: activeID, ProductID: product.ID, ProductName: product.Name,
		Size: size, Quantity: quantity,
	})
	return map[string]any{"status": "cart_updated", "product": product.Name, "size": size, "quantity": quantity}, nil
}

func (e *executor) removeFromCart(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string `json:"product_id"`
		Size      string `json:"size"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	product, activeID, err := e.cartMutation(ctx, in.ProductID)
	if err != nil {
		return nil, err
	}
	size := strings.TrimSpace(in.Size)
	if size != "" {
		matched := ""
		for _, option := range product.Sizes {
			if strings.EqualFold(option, size) {
				matched = option
				break
			}
		}
		if matched == "" {
			return nil, failure("INVALID_SIZE", "Ukuran "+size+" tidak ada pada produk itu.")
		}
		size = matched
	}
	e.actions = append(e.actions, UIAction{
		Type: "REMOVE_FROM_CART", StoreID: activeID, ProductID: product.ID, ProductName: product.Name, Size: size,
	})
	return map[string]any{"status": "removed_from_cart", "product": product.Name, "size": size}, nil
}

func (e *executor) clearCart(_ context.Context, _ json.RawMessage) (any, error) {
	activeID, err := e.requireActiveStore()
	if err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{Type: "CLEAR_CART", StoreID: activeID})
	return map[string]any{"status": "cart_cleared"}, nil
}

func (e *executor) tryOnProduct(ctx context.Context, args json.RawMessage) (any, error) {
	var in struct {
		ProductID string `json:"product_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	action := UIAction{Type: "TRY_ON"}
	if strings.TrimSpace(in.ProductID) != "" {
		product, err := e.cartProduct(ctx, in.ProductID)
		if err != nil {
			return nil, err
		}
		e.addProductCards(product)
		action.StoreID = product.StoreID
		action.StoreName = product.StoreName
		action.ProductID = product.ID
		action.ProductName = product.Name
		action.FocusCategory = product.Category
	} else {
		activeID, err := e.requireActiveStore()
		if err != nil {
			return nil, err
		}
		store, err := e.resolveStore(ctx, activeID, "")
		if err != nil {
			return nil, err
		}
		action.StoreID = activeID
		action.StoreName = store.Name
	}
	e.actions = append(e.actions, action)
	return map[string]any{"status": "opening_fitting_room", "product": action.ProductName}, nil
}

func (e *executor) openCart(_ context.Context, _ json.RawMessage) (any, error) {
	activeID, err := e.requireActiveStore()
	if err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{Type: "OPEN_CART", StoreID: activeID})
	return map[string]any{"status": "opening_cart"}, nil
}

func (e *executor) exitStore(_ context.Context, _ json.RawMessage) (any, error) {
	activeID, err := e.requireActiveStore()
	if err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{Type: "EXIT_STORE", StoreID: activeID})
	return map[string]any{"status": "returning_to_map"}, nil
}

func (e *executor) openPage(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Page      string `json:"page"`
		OrderCode string `json:"order_code"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	page := strings.TrimSpace(in.Page)
	switch page {
	case "dashboard", "orders", "voucher", "profile", "home":
	default:
		return nil, failure("INVALID_PAGE", "page harus dashboard, orders, voucher, profile, atau home. Untuk toko 3D pakai visit_store.")
	}
	action := UIAction{Type: "OPEN_PAGE", Page: page}
	orderCode := strings.ToUpper(strings.TrimSpace(in.OrderCode))
	if orderCode != "" {
		if page != "orders" {
			return nil, failure("INVALID_ORDER_CODE", "order_code hanya berlaku bila page=\"orders\".")
		}
		if !orderCodePattern.MatchString(orderCode) {
			return nil, failure("INVALID_ORDER_CODE", "Kode pesanan harus berformat ORD-YYYYMMDD-XXXXXX. Ambil dari get_my_orders atau get_store_orders.")
		}
		action.OrderCode = orderCode
	}
	e.actions = append(e.actions, action)
	return map[string]any{"status": "opening_page", "page": page, "order_code": action.OrderCode}, nil
}

// exitTryOn tidak menyentuh database: halaman ruang coba menangani navigasinya
// sendiri. StoreID diisi bila ada agar widget bisa fallback ke toko yang benar.
func (e *executor) exitTryOn(_ context.Context, _ json.RawMessage) (any, error) {
	e.actions = append(e.actions, UIAction{Type: "EXIT_TRYON", StoreID: e.activeID})
	return map[string]any{"status": "returning_to_store"}, nil
}

func (e *executor) removeGarment(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Slot      string `json:"slot"`
		ProductID string `json:"product_id"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if e.view != "tryon" {
		return nil, failure("NOT_IN_TRYON", "Pengguna tidak sedang di ruang coba. Buka ruang coba dulu lewat try_on_product.")
	}
	slot := strings.TrimSpace(in.Slot)
	switch slot {
	case "", "top", "bottom", "shoes":
	default:
		return nil, failure("INVALID_SLOT", "slot harus top, bottom, atau shoes.")
	}
	productID := strings.TrimSpace(in.ProductID)
	if productID != "" && !uuidPattern.MatchString(productID) {
		return nil, failure("INVALID_PRODUCT_ID", "product_id harus UUID.")
	}
	e.actions = append(e.actions, UIAction{Type: "REMOVE_GARMENT", StoreID: e.activeID, Slot: slot, ProductID: productID})
	return map[string]any{"status": "removing_garment", "slot": slot, "product_id": productID}, nil
}

// requireTryOn menolak aksi ruang coba bila pengguna tidak di sana.
func (e *executor) requireTryOn() error {
	if e.view != "tryon" {
		return failure("NOT_IN_TRYON", "Pengguna tidak sedang di ruang coba. Buka ruang coba dulu lewat try_on_product.")
	}
	return nil
}

func (e *executor) takeHdPhoto(_ context.Context, _ json.RawMessage) (any, error) {
	if err := e.requireTryOn(); err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{Type: "TAKE_HD_PHOTO", StoreID: e.activeID})
	return map[string]any{"status": "taking_hd_photo", "message": "Pengguna akan melihat dialog persetujuan sebelum fotonya diproses AI."}, nil
}

func (e *executor) downloadPhoto(_ context.Context, _ json.RawMessage) (any, error) {
	if err := e.requireTryOn(); err != nil {
		return nil, err
	}
	e.actions = append(e.actions, UIAction{Type: "DOWNLOAD_PHOTO", StoreID: e.activeID})
	return map[string]any{"status": "downloading_photo"}, nil
}

func (e *executor) camera(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Operation string `json:"operation"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	if err := e.requireTryOn(); err != nil {
		return nil, err
	}
	op := strings.TrimSpace(in.Operation)
	switch op {
	case "on", "off", "flip":
	default:
		return nil, failure("INVALID_OPERATION", "operation harus on, off, atau flip.")
	}
	e.actions = append(e.actions, UIAction{Type: "CAMERA", StoreID: e.activeID, CameraOp: op})
	return map[string]any{"status": "camera_" + op}, nil
}

func (e *executor) setTheme(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Mode string `json:"mode"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	mode := strings.ToLower(strings.TrimSpace(in.Mode))
	switch mode {
	case "light", "dark", "toggle":
	default:
		return nil, failure("INVALID_THEME", "mode harus light, dark, atau toggle.")
	}
	e.actions = append(e.actions, UIAction{Type: "SET_THEME", ThemeMode: mode})
	return map[string]any{"status": "theme_changed", "mode": mode}, nil
}

func (e *executor) controlAudio(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Operation string `json:"operation"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	op := strings.ToLower(strings.TrimSpace(in.Operation))
	switch op {
	case "on", "off", "toggle":
	default:
		return nil, failure("INVALID_OPERATION", "operation harus on, off, atau toggle.")
	}
	e.actions = append(e.actions, UIAction{Type: "CONTROL_AUDIO", AudioOp: op})
	return map[string]any{"status": "audio_" + op, "operation": op}, nil
}

func (e *executor) controlTour(_ context.Context, args json.RawMessage) (any, error) {
	var in struct {
		Operation string `json:"operation"`
		Target    string `json:"target"`
	}
	if err := decodeArgs(args, &in); err != nil {
		return nil, err
	}
	op := strings.ToLower(strings.TrimSpace(in.Operation))
	switch op {
	case "start", "stop", "next", "prev":
	default:
		return nil, failure("INVALID_OPERATION", "operation harus start, stop, next, atau prev.")
	}
	target := strings.ToLower(strings.TrimSpace(in.Target))
	if target == "" {
		target = "page"
	}
	switch target {
	case "page", "virty":
	default:
		return nil, failure("INVALID_TARGET", "target harus page atau virty.")
	}
	e.actions = append(e.actions, UIAction{Type: "CONTROL_TOUR", TourOp: op, TourTarget: target})
	return map[string]any{"status": "tour_" + op, "target": target}, nil
}

func (e *executor) uploadTryOnPhoto(ctx context.Context, _ json.RawMessage) (any, error) {
	if e.view != "tryon" && e.view != "store" {
		return nil, failure("NOT_IN_STORE_OR_TRYON", "Unggah foto coba hanya bisa dibuka dari dalam toko 3D atau ruang coba. Kunjungi toko dulu lewat visit_store.")
	}
	action := UIAction{Type: "UPLOAD_TRYON_PHOTO", StoreID: e.activeID}
	if e.activeID != "" {
		if store, err := e.resolveStore(ctx, e.activeID, ""); err == nil {
			action.StoreName = store.Name
		}
	}
	e.actions = append(e.actions, action)
	return map[string]any{
		"status":  "opening_photo_upload",
		"message": "Mode Photo Try-On dan pemilih foto diri dibuka. Bila dialog file tidak terbuka otomatis karena aturan browser, minta pengguna menekan tombol Pilih/Ganti foto.",
	}, nil
}

// logout tidak menyentuh database: penutupan sesi Supabase dilakukan frontend
// (widget Virty ada di semua halaman), lalu diarahkan ke halaman login.
func (e *executor) logout(_ context.Context, _ json.RawMessage) (any, error) {
	e.actions = append(e.actions, UIAction{Type: "LOGOUT"})
	return map[string]any{"status": "logging_out"}, nil
}

