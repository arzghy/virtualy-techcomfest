# Instruksi Pembuatan Dashboard Peta Spasial (`MapLibre GL JS`), Manajemen Toko & Produk, serta Auto-Display 3D

> **Status & Cara Pakai Dokumen Ini:**  
> File `dashboard.md` ini (bersama `virtual.md` dan `landing.md`) adalah spesifikasi halaman **Dashboard setelah Login** yang telah diselaraskan dengan implementasi final **Virtualy**. Mengintegrasikan **Peta Spasial 3D `MapLibre GL JS` + PostGIS**, **Buat/Ubah Toko (maks. 1 toko aktif/akun)**, **Popup Toko + Masuk ke Butik 3D (`/simulation/[storeName]`)**, **Manajemen Produk dengan Ekstraksi Warna & Motif Otomatis dari Foto Wajib**, serta **Spotlight Onboarding Tour**.

---

## Peran & Tujuan Utama

**Senior Fullstack & Geospatial 3D Web Engineer** (`MapLibre GL JS`, database spasial PostGIS/GeoJSON, Three.js, dan pemrosesan gambar ke tekstur 3D).

Halaman **Dashboard Utama (`/dashboard`)** menyediakan alur lengkap berikut:
1. **Tampilan Utama Peta Spasial 3D (`MapLibre GL JS`):** Menampilkan seluruh toko UMKM fashion yang terdaftar sebagai pin interaktif 3D di peta, lengkap dengan kontrol zoom, kompas, mode 3D, dan tombol **Lokasi Saya**.
2. **Fitur Buat / Ubah Profil Toko dengan Data Spasial (`CreateStoreDrawer`):** User dapat membuat 1 toko aktif (foto dipotong 16:9 dengan `ImageCropper`, lokasi dikonversi menjadi PostGIS Point, warna fasad pin peta, nama toko, serta rating & review), lalu toko tersebut **otomatis muncul di peta**.
3. **Popup Detail Toko & Masuk ke Toko Virtual 3D:** Mengklik pin toko memunculkan popup berisi foto, alamat spasial, nama toko, rata-rata rating, ulasan/review, tombol pemilik (**Edit profil / Desain Toko 3D**), dan tombol **"Kunjungi Toko"** menuju `/simulation/[storeName]` (menampilkan produk milik toko tersebut — atau **rak kosong** bila belum ada produk).
4. **Manajemen Produk Toko + Auto Ekstraksi Warna & Motif ke 10 Template 3D (`.glb`):** Pemilik dapat menambahkan produk (foto wajib dipotong 4:3, kategori 1–10, nama barang, harga, diskon, ukuran wajib, jumlah/stok), di mana foto otomatis diekstrak warna & motifnya untuk ditempelkan ke template `.glb` yang sesuai (tanpa input warna manual) dan langsung dipajang di butik 3D.

---

## 1. Standar Konversi Lokasi Posisi Toko ke Data Spasial

Setiap kali user memasukkan lokasi posisi toko (melalui **klik/geser pin langsung di mini-map**, **pencarian alamat / Geocoding**, atau tombol **"Gunakan lokasi saya"**):

1. **Konversi Wajib ke Data Spasial (`WGS84 / SRID 4326`):**
   - Ambil koordinat presisi `longitude` (`lng`) dan `latitude` (`lat`).
   - Lakukan *Reverse Geocoding* (`geocode.ts` — Mapbox Geocoding opsional bila `NEXT_PUBLIC_MAPBOX_TOKEN` tersedia, atau fallback Nominatim) untuk mengisi alamat teks yang mudah dibaca manusia.
   - Simpan ke database PostgreSQL + PostGIS: `location GEOGRAPHY(Point, 4326)` menggunakan `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography` sekaligus kolom numerik `latitude` & `longitude` *(urutan standar GeoJSON/MapLibre selalu `[longitude, latitude]`)*.
2. **Manfaat Data Spasial:**
   - Langsung kompatibel dengan `GeoJSONSource` di **MapLibre GL JS** (*3D buildings*, *flyTo*, dan sinkronisasi marker daftar).
   - Memungkinkan query spasial seperti **"cari toko terdekat"** (`ST_DWithin` & `ST_Distance`) baik untuk tombol **Terdekat** di dashboard maupun **Virty AI**.

---

## 2. Desain & Fitur Utama Dashboard (Setelah Login)

### A. Layout Dashboard
- **Canvas Utama (Full Area):** Peta interaktif **MapLibre GL JS** (*3D buildings pitch*, kontrol zoom/compass/3D, tombol **Lokasi Saya**, bilah pencarian toko/alamat, dan combobox **Kab/Kota Indonesia**).
- **Sidebar Kiri:**
  - Header `virtualy.` dengan tombol **Panduan (`?`)**, pengalih tema **Pagi/Malam**, dan tombol tutup sidebar.
  - Ilustrasi strip langit **`VirtyFlight`**: menampilkan **matahari** saat Light Mode dan **bulan sabit + bintang** saat Dark Mode.
  - Tombol CTA utama: **`+ Buat toko`** (atau **`Kelola toko saya`** jika user sudah memiliki toko; dibatasi maks. **1 toko aktif per pengguna**).
  - Filter cepat: tombol **Terdekat** + *segmented control* **Rating minimal** (`Semua | 4,0+ | 4,5+`) bergaya elevasi permukaan tanpa *double border*.
  - Daftar ringkas toko (*scrollable list* dengan filter kota & urutan `Kota A–Z`, `Kota Z–A`, `Rating`) yang tersinkronisasi dengan pin di peta.
- **Kanan Atas & Bawah:** Menu akun desktop (**Profil & Analitik**, **Pesanan & Voucher**, **Tukar Voucher `/dashboard/voucher`**, Keluar) dan peluncur **Virty AI (`VirtyGaze`)** yang matanya mengikuti kursor.
- **Panduan Interaktif (*Spotlight Onboarding Tour*):** Tur otomatis & tombol `?` memandu langkah demi langkah elemen utama dashboard (serta panduan internal ketika membuka drawer **Buat/Ubah Profil Toko**).

### B. Form "Buat Toko / Ubah Profil Toko" (`CreateStoreDrawer`)
Sediakan form pembuatan & pembaruan toko dengan field berikut:
1. **Foto Toko (`image_url`):** Pilih foto tampak depan (JPG/PNG/WebP), dipotong lewat `ImageCropper` (16:9) + opsi *"Potong ulang"* & *"Hapus foto"*.
2. **Warna Fasad di Peta (`facade_color`):** Tersedia saat mode edit untuk menyesuaikan warna pin fasad toko.
3. **Nama Toko (`name`):** Input teks nama toko UMKM.
4. **Lokasi Posisi Toko (`location` — Konversi Spasial):**
   - Mini-map interaktif (`MapLibre`) dengan pin yang dapat diklik/digeser.
   - Kolom pencarian alamat + tombol **"Gunakan lokasi saya"**.
   - Pratinjau alamat hasil *reverse geocoding* serta koordinat spasial & GeoJSON Point.
5. **Perilaku Setelah Submit:** Pin toko langsung muncul/diperbarui di peta tanpa refresh halaman, dengan batas maksimal **1 toko aktif per akun** (`stores_one_active_per_owner`).

### C. Popup Informasi Toko di Peta
Saat user mengklik pin toko mana pun di peta, tampilkan **StorePopupCard** dengan informasi lengkap:
1. **Gambar Toko** (rasio 16:9 rapi di bagian atas kartu popup).
2. **Nama Toko** & alamat spasial lengkap.
3. **Jumlah Rating & Skor Bintang** (atau info belum ada rating untuk toko baru).
4. **Ulasan Pengunjung** + modal **ReviewDialog** untuk menulis/mengedit ulasan 1–5 bintang (1 ulasan per user per toko; pemilik tidak bisa mengulas tokonya sendiri).
5. **Tombol Utama: "Kunjungi Toko"** (mengarah ke `/simulation/[storeName]`), serta aksi pemilik toko (**Ubah profil toko**, **Kelola toko / Desain 3D**, **Nonaktifkan / Hapus permanen**).

---

## 3. Masuk dari Peta ke Toko Virtual 3D (`/simulation/[storeName]`)

Ketika tombol **"Kunjungi Toko"** ditekan:
1. Halaman membuka butik 3D milik toko (`StoreRecord` + `theme` kustom toko dari `stores.theme`) di `/simulation/[storeName]`.
2. **Kondisi Display Produk Dinamis:**
   - Jika toko memiliki produk, produk di-render di rak 3D sesuai kategorinya (`1–10`) lengkap dengan warna & motif hasil ekstraksi foto.
   - Jika toko belum memiliki produk, seluruh rak tampil kosong bersih dengan tombol aksi cepat untuk pemilik toko menambah produk atau mendesain interior.
3. Tombol kembali di header membawa pengunjung kembali ke peta `/dashboard`.

---

## 4. Manajemen Produk Toko & Fungsi Otomatis Warna/Motif ke 10 Template 3D (`.glb`)

Pemilik toko dapat membuka panel **"Kelola / Tambah Produk"** dari Dashboard maupun dari dalam Toko Virtual 3D miliknya.

### A. Field Wajib Form Tambah / Edit Produk
1. **Kategori 3D (Dropdown 10 Jenis Pakaian sesuai `virtual.md`):**
   - `kaos_pendek` (Kaos Lengan Pendek — `01_kaos_lengan_pendek.glb`)
   - `kaos_panjang` (Kaos Lengan Panjang — `02_kaos_lengan_panjang.glb`)
   - `celana_panjang` (Celana Panjang — `03_celana_panjang.glb`)
   - `celana_pendek` (Celana Pendek — `04_celana_pendek.glb`)
   - `sepatu` (Sepatu — `05_sepatu.glb`)
   - `rok_panjang` (Rok Panjang — `06_rok_panjang.glb`)
   - `rok_pendek` (Rok Pendek — `07_rok_pendek.glb`)
   - `kemeja_pendek` (Kemeja Lengan Pendek — `08_kemeja_lengan_pendek.glb`)
   - `kemeja_panjang` (Kemeja Lengan Panjang — `09_kemeja_lengan_panjang.glb`)
   - `jaket` (Jaket / Outer — `10_jaket.glb`)
2. **Nama Barang (`name`):** Contoh *"Kemeja Batik Parang Slim Fit"*.
3. **Harga (`price`):** Nominal Rupiah (`integer`), misal `185000`.
4. **Diskon (`discount_percent`):** Persentase `0`–`99`% (otomatis menghitung `final_price = price * (1 - discount_percent / 100)` dan menampilkan tag coret harga + badge diskon di UI detail produk).
5. **Ukuran (`sizes`):** Pilihan multi-select / tag (contoh pakaian: `S, M, L, XL, XXL`; contoh sepatu: `38, 39, 40, 41, 42, 43, 44`).
6. **Warna (`color_name` & `primary_color_hex`):** **Terisi otomatis** dari hasil analisis foto yang diunggah (ditampilkan sebagai *color swatch* read-only). Tidak ada input/koreksi warna manual — satu-satunya sumber warna & motif adalah foto produk.
7. **Jumlah / Stok (`stock`):** Jumlah unit tersedia (`integer >= 0`).
8. **Foto Produk (`photo_url`):** **WAJIB** — upload gambar pakaian (JPG/PNG/WebP). Setelah file dipilih, **pemotong foto (cropper)** terbuka: user menggeser, zoom (100–300%), dan memutar 90° untuk menempatkan produk di bingkai **4:3**; hanya area bingkai yang dipakai. Tanpa foto, produk tidak bisa disimpan (backend menolak dengan field `imageUrl`). Foto hasil potongan menjadi sumber warna/motif 3D dan tampil di panel detail produk bersama nama, harga, ukuran, dan stok saat pembeli menekan barang. Tombol **"Potong ulang"** membuka lagi cropper dari file asli.

### B. Fungsi Otomatis Ekstraksi Warna & Motif Foto → Template 3D `.glb`
Implementasikan fungsi terpusat (misal `extractGarmentAppearance(imageFile)` dan `applyAppearanceToGlb(glbScene, appearance)`):

1. **Isolasi Objek Pakaian (*Background Removal*):**
   - Saat user memilih file foto, **cropper 4:3** memungkinkan pemilihan area produk (geser/zoom/putar) sebelum diproses di HTML5 Canvas (atau library background removal client-side) untuk menghilangkan warna latar belakang di tepi gambar agar hanya piksel kain pakaian yang dianalisis.
2. **Ekstraksi Warna Dominan & Sekunder:**
   - Jalankan *color quantization / K-Means* pada piksel kain untuk menghasilkan `primary_color_hex` (otomatis mengisi kolom **Warna**) dan `secondary_color_hex` (untuk aksen kerah/manset `mat_fabric_secondary`).
3. **Ekstraksi Motif / Tekstur Kain (`pattern_texture_url`):**
   - Ambil *center fabric crop* (`512×512 px`) dari area tengah pakaian bebas background.
   - Deteksi otomatis apakah kain **polos** atau **bermotif** berdasarkan variansi warna & kontras piksel (tetap sediakan pemilih mode untuk user: *Otomatis / Polos / Motif Kain Berulang / Sablon Depan* + slider *Skala Motif*).
   - **Mode Polos:** Aplikasikan `primary_color_hex` ke `mat_fabric_primary.color` + *fabric weave normal/roughness map* bawaan agar tekstur kain tetap realistis.
   - **Mode Bermotif:** Buat tekstur tile `MirroredRepeatWrapping` (`SRGBColorSpace`) dari potongan motif foto → pasang ke `mat_fabric_primary.map` dengan tetap menjaga `normalMap` serat kain, sementara material non-kain (`mat_hardware` kancing/resleting/hanger dan `mat_sole` sol sepatu) **tidak ikut berubah**.
   - **Mode Sablon Depan:** Proyeksikan gambar tanpa background ke area UV depan dengan warna dasar `primary_color_hex` di sekitarnya.
4. **Live 3D Preview & Auto-Display di Toko Virtual:**
   - Begitu foto selesai dipotong & diproses di `ProductStudio`, tampilkan **GarmentPreview** (mini 3D preview dari template `.glb` sesuai warna & motifnya).
   - Saat user klik **"Pajang di toko virtual"**, foto asli diunggah ke storage (Cloudinary signed upload / fallback Supabase Storage) lalu data produk disimpan ke database dan langsung muncul di rak butik 3D.

---

## 5. Skema Database Aktual (PostGIS, Desain Toko & Produk)

Lihat definisi tabel lengkap di `supabase/migrations/0001_initial.sql` hingga `0009_virty_memory_lockdown.sql` (`profiles`, `stores` dengan kolom `location GEOGRAPHY(Point, 4326)`, `facade_color`, `theme JSONB`, serta unique index `stores_one_active_per_owner`, `store_reviews`, dan `products` dengan `color_name`, `texture_mode`, `pattern_repeat`, `photo_url`).

---

## 6. Struktur Modul Aktual & Checklist Kriteria Selesai (*Definition of Done*)

```text
frontend/src/
├── app/dashboard/
│   ├── page.tsx                  # Halaman utama Peta Spasial 3D
│   └── voucher/page.tsx          # Panel Verifikasi & Tukar Voucher pemilik toko
├── dashboard/
│   ├── stores.ts                 # API toko, produk, tema 3D & ulasan
│   ├── spatial.ts                # Helper koordinat, GeoJSON Point & jarak
│   ├── geocode.ts                # Pencarian alamat & reverse geocoding
│   └── analytics.ts              # Client API analitik penjualan
├── components/dashboard/
│   ├── DashboardApp.tsx          # Orkestrasi peta, sidebar VirtyFlight, filter, tour & widget Virty
│   ├── StoreMap.tsx              # Komponen peta MapLibre GL JS 3D + tombol Lokasi Saya
│   ├── CreateStoreDrawer.tsx     # Drawer buat/ubah profil toko + mini-map + Spotlight Tour
│   ├── StorePopupCard.tsx        # Popup pin toko + aksi pemilik + masuk butik 3D
│   ├── ReviewDialog.tsx          # Modal lihat & tulis ulasan/rating
│   ├── AccountMenu.tsx           # Menu akun desktop & mobile
│   └── tour-steps.ts             # Langkah panduan Spotlight Dashboard
├── components/boutique/
│   ├── ProductStudio.tsx         # Form produk (wajib foto 4:3 & ukuran) + Live 3D Preview + Tour
│   └── StoreDesigner.tsx         # Drawer kustomisasi desain butik 3D + Tour
└── utils/
    └── imageColorPattern.ts      # Ekstraksi warna dominan & tekstur motif kain ke .glb
```

### Checklist Kriteria Selesai:
- [x] Setelah login, Dashboard menampilkan **Peta MapLibre GL JS** 3D interaktif sebagai tampilan utama.
- [x] User dapat membuat **1 toko aktif** lengkap dengan foto 16:9, nama toko, dan titik lokasi (dikonversi menjadi **PostGIS Point**).
- [x] Toko yang baru dibuat langsung muncul sebagai pin di peta tanpa refresh, dan strip `VirtyFlight` menampilkan matahari (pagi) / bulan sabit (malam).
- [x] Mengklik pin menampilkan popup berisi gambar, alamat, nama, rating, ulasan, dan tombol **"Kunjungi Toko"** menuju `/simulation/[storeName]`.
- [x] Form Tambah Produk (`ProductStudio`) memiliki kategori 1–10, nama, harga, diskon, ukuran wajib, stok, dan foto wajib 4:3 dengan ekstraksi warna & motif otomatis ke Live 3D Preview.
- [x] Panduan **Spotlight Onboarding Tour** aktif di Dashboard maupun di dalam modal/drawer utama (`CreateStoreDrawer`, `ProductStudio`, `StoreDesigner`).
