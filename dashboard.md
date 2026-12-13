# Instruksi Pembuatan Dashboard Peta Spasial (Mapbox), Manajemen Toko & Produk, serta Auto-Display 3D

> **Cara Pakai Dokumen Ini:**  
> Berikan file `dashboard.md` ini (bersama `virtual.md` dan `landing.md`) kepada AI Coding Agent sebagai spesifikasi pembuatan halaman **Dashboard setelah Login**. AI wajib mengintegrasikan **Peta Spasial Mapbox**, **Pembuatan Toko Berbasis Data Spasial**, **Popup Toko + Teleport ke Toko Virtual 3D**, serta **Manajemen Produk dengan Ekstraksi Warna & Motif Otomatis ke 10 Template `.glb`**.

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior Fullstack & Geospatial 3D Web Engineer** (ahli Mapbox GL JS, database spasial PostGIS/GeoJSON, Three.js, dan pemrosesan gambar ke tekstur 3D).

Tugasmu adalah membangun halaman **Dashboard Utama (Setelah Login)** dengan alur lengkap berikut:
1. **Tampilan Utama Peta Spasial (Mapbox GL JS):** Menampilkan seluruh toko UMKM fashion yang terdaftar sebagai pin interaktif di peta.
2. **Fitur Buat Toko dengan Data Spasial:** User dapat membuat toko baru (gambar toko, lokasi posisi toko yang dikonversi menjadi data spasial, nama toko, serta sistem rating & review), lalu toko tersebut **otomatis muncul di peta Mapbox**.
3. **Popup Detail Toko & Teleport ke Toko Virtual 3D:** Mengklik pin toko di peta memunculkan popup berisi gambar, lokasi, nama toko, jumlah rating, ulasan/review, dan tombol **"Kunjungi Toko"** yang memicu **animasi teleportasi masuk ke Toko Virtual 3D khusus milik toko tersebut** (menampilkan produk yang dijual toko tersebut — atau **rak kosong** bila toko belum memiliki produk).
4. **Manajemen Produk Toko + Auto Ekstraksi Warna & Motif ke 10 Template 3D (`.glb`):** User dapat menambahkan produk (kategori 1–10, nama barang, harga, diskon, ukuran, warna, jumlah/stok, dan foto), di mana foto yang diunggah otomatis diambil warna dan motifnya untuk ditempelkan ke template `.glb` yang sesuai dan langsung ditampilkan di Toko Virtual 3D milik toko tersebut.

---

## 1. Standar Konversi Lokasi Posisi Toko ke Data Spasial

Setiap kali user memasukkan lokasi posisi toko (melalui **klik/geser pin langsung di peta Mapbox**, **pencarian alamat / Mapbox Geocoding**, atau tombol **"Gunakan Lokasi Saya"**):

1. **Konversi Wajib ke Data Spasial (`WGS84 / SRID 4326`):**
   - Ambil koordinat presisi `longitude` (`lng`) dan `latitude` (`lat`).
   - Lakukan *Reverse Geocoding* (Mapbox Geocoding API) untuk mengisi alamat teks yang mudah dibaca manusia (`alamat_lengkap`).
   - Simpan ke database dalam format **Data Spasial**:
     - **PostgreSQL + PostGIS (Direkomendasikan):** `location GEOGRAPHY(Point, 4326)` menggunakan `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography` (tetap simpan kolom numerik `latitude` & `longitude` untuk kemudahan serialisasi).
     - **MongoDB / NoSQL:** Objek **GeoJSON Point** dengan indeks `2dsphere`:
       ```json
       {
         "type": "Point",
         "coordinates": [107.619123, -6.917464]
       }
       ```
       *(Penting: urutan standar GeoJSON & Mapbox selalu `[longitude, latitude]`).*
2. **Alasan & Manfaat Data Spasial:**
   - Langsung kompatibel dengan `GeoJSONSource` di **Mapbox GL JS** (mendukung *marker clustering*, filter viewport/bounding box, dan *flyTo*).
   - Memungkinkan query spasial seperti **"cari toko dalam radius X km"** (`ST_DWithin` / `$nearSphere`) baik untuk filter dashboard maupun untuk **AI Calling Function** (Virty).

---

## 2. Desain & Fitur Utama Dashboard (Setelah Login)

### A. Layout Dashboard
- **Canvas Utama (Full Area):** Peta interaktif **Mapbox GL JS** (*3D buildings pitch*, kontrol zoom/compass, geolocate user, dan *search bar* pencarian nama toko atau alamat).
- **Header / Sidebar Melayang (Glassmorphism / Clean Modern):**
  - Profil user yang sedang login & tombol Logout.
  - Tombol CTA utama: **"+ Buat Toko"** (atau **"Kelola Toko Saya"** jika user sudah memiliki toko).
  - Filter cepat: filter berdasarkan **10 kategori pakaian**, **rating minimal**, dan **toko terdekat**.
  - Daftar ringkas toko (*scrollable list*) yang tersinkronisasi dengan pin di peta (klik item di daftar → peta `flyTo` ke pin toko dan membuka popup).

### B. Form "Buat Toko" (*Create Store Modal / Drawer*)
Sediakan form pembuatan toko dengan field berikut:
1. **Gambar Toko (`store_image`):** Upload foto tampak depan / banner toko (JPG/PNG/WebP + preview).
2. **Nama Toko (`name`):** Input teks nama toko UMKM.
3. **Lokasi Posisi Toko (`location` — Konversi Spasial):**
   - Peta mini interaktif (*Mapbox Location Picker*) dengan pin yang dapat diklik/digeser (*draggable pin*).
   - Kolom pencarian alamat (*autocomplete geocoding*) + tombol *"Ambil Lokasi Saat Ini"*.
   - Menampilkan pratinjau alamat hasil *reverse geocoding* beserta koordinat spasial `(Lat, Lng)` yang akan disimpan sebagai **GeoJSON Point / PostGIS Point**.
4. **Rating & Review (`rating_avg`, `rating_count`, `reviews`):**
   - Saat toko baru dibuat, otomatis diinisialisasi dengan `rating_avg = 0`, `rating_count = 0`, dan daftar review kosong (atau opsional bisa diisi/diuji lewat fitur **"Tulis Review & Beri Rating"** oleh pengunjung toko).
5. **Perilaku Setelah Submit:**
   - Simpan data toko + titik spasial ke database.
   - **Pin/Marker toko otomatis langsung muncul di peta Mapbox Dashboard tanpa perlu refresh halaman.**
   - Peta melakukan animasi `map.flyTo({ center: [lng, lat], zoom: 16, pitch: 45 })` ke lokasi toko baru dan langsung membuka popup-nya.

### C. Popup Informasi Toko di Peta Mapbox
Saat user menekan/mengklik pin toko mana pun di peta Mapbox, tampilkan **Custom Mapbox Popup** dengan informasi lengkap:
1. **Gambar Toko** (rasio 16:9 rapi di bagian atas kartu popup).
2. **Nama Toko**.
3. **Lokasi Posisi Toko** (alamat teks lengkap + badge koordinat spasial / jarak dari user bila geolokasi aktif).
4. **Jumlah Rating & Skor Bintang** (contoh: `★ 4.8 (32 ulasan)` atau `Belum ada rating` untuk toko baru).
5. **Review Pengunjung** (cuplikan 1–2 review terbaru + tombol/tab **"Lihat & Tulis Review"** agar user bisa memberi rating 1–5 bintang dan komentar yang langsung meng-update skor toko).
6. **Tombol Utama: "Kunjungi Toko" (Teleport ke Toko Virtual 3D)**.
   - Jika user yang login adalah **pemilik toko tersebut**, tampilkan juga tombol sekunder **"Kelola Produk"** di samping tombol *"Kunjungi Toko"*.

---

## 3. Teleport dari Peta Mapbox ke Toko Virtual 3D Milik Toko

Ketika tombol **"Kunjungi Toko"** pada popup Mapbox ditekan:

1. **Animasi Transisi Teleportasi:**
   - Kamera peta Mapbox melakukan zoom-in cepat ke koordinat pin toko (`map.flyTo` *dive effect*).
   - Memicu **efek teleportasi sinematik** (*glowing portal / FOV warp / white-gold flash*, konsisten dengan `landing.md`) sambil memuat data produk milik `store_id` tersebut di latar belakang.
2. **Mendarat di Ruang Toko Virtual 3D Khusus Toko Tersebut (Mengacu pada `virtual.md`):**
   - Menggunakan arsitektur butik hangat menghadap **jendela kaca panorama besar dengan pemandangan indah** serta **10 unit rak/podium display** sesuai spesifikasi `virtual.md`.
   - Tampilkan **papan nama toko & info rating toko tersebut** di interior/HUD atas layar.
3. **Kondisi Display Produk Dinamis:**
   - **Jika Toko Sudah Memiliki Produk:** Hanya produk milik `store_id` tersebut yang di-render dan dipajang ke dalam rak 3D sesuai kategorinya (1–10) lengkap dengan warna & motif hasil ekstraksi foto masing-masing produk.
   - **Jika Toko Belum Memiliki Produk (`products.length === 0`):**
     - **Seluruh 10 rak/podium di dalam Toko Virtual 3D tetap tampil KOSONG** (hanya ruangan butik, rak bersih, dan pemandangan indah di jendela).
     - Tampilkan notifikasi HUD halus: *"Toko ini belum memajang produk apa pun."*
     - Jika user adalah pemilik toko tersebut, tampilkan tombol CTA menonjol **"+ Tambah Produk Pertama ke Rak 3D"** langsung di dalam tampilan toko.
4. **Interaksi di Dalam Toko Virtual 3D:**
   - Klik produk 3D di rak → tampilkan detail lengkap: **nama barang**, **harga asli**, **diskon & harga setelah diskon**, **pilihan ukuran**, **warna**, **sisa jumlah/stok**, foto asli, dan tombol beli/keranjang.
   - Tombol **"← Kembali ke Peta Dashboard"** untuk teleport kembali ke tampilan peta Mapbox Dashboard pada posisi pin toko tersebut.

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
   - Begitu foto selesai diunggah di form Tambah Produk, tampilkan **Mini 3D Preview** dari template `.glb` yang sudah otomatis berubah warna & motifnya.
   - Saat user klik **"Simpan Produk"**, simpan data produk + hasil ekstraksi (`primary_color_hex`, `secondary_color_hex`, `pattern_texture_url`, `texture_mode`, `texture_scale`) ke database.
   - Begitu toko tersebut dikunjungi lewat tombol **"Kunjungi Toko"** di Mapbox (atau langsung jika sedang di dalam toko), sistem memuat `.glb` sesuai kategori, meng-clone materialnya, menerapkan hasil ekstraksi tersebut, dan **langsung memajangnya di slot rak kategori yang tepat**.

---

## 5. Skema Database Terpadu (Mendukung Spasial Mapbox, 3D Display & AI Calling Function)

Pastikan struktur data/tabel memiliki kolom lengkap berikut (dapat diimplementasikan dengan PostgreSQL + PostGIS / Supabase, Prisma, atau backend pilihan proyek):

```sql
-- 1. Tabel Toko (dengan Data Spasial PostGIS / WGS84)
CREATE TABLE stores (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id        UUID NOT NULL REFERENCES users(id),
  name            VARCHAR(150) NOT NULL,
  image_url       TEXT NOT NULL,
  address         TEXT NOT NULL,
  latitude        DOUBLE PRECISION NOT NULL,
  longitude       DOUBLE PRECISION NOT NULL,
  location        GEOGRAPHY(Point, 4326) NOT NULL, -- Data Spasial untuk Mapbox & Query Radius
  rating_avg      NUMERIC(3,2) NOT NULL DEFAULT 0.00,
  rating_count    INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX idx_stores_location ON stores USING GIST (location);

-- 2. Tabel Review & Rating Toko
CREATE TABLE store_reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id        UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  rating          SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment         TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabel Produk Toko (Terhubung ke 10 Template 3D .glb)
CREATE TABLE products (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id                UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  category_template       VARCHAR(30) NOT NULL, -- kaos_pendek | kaos_panjang | celana_panjang | celana_pendek | sepatu | rok_panjang | rok_pendek | kemeja_pendek | kemeja_panjang | jaket
  name                    VARCHAR(180) NOT NULL,
  price                   INTEGER NOT NULL CHECK (price >= 0),
  discount_percent        NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 99),
  sizes                   JSONB NOT NULL DEFAULT '[]', -- contoh: ["S", "M", "L", "XL"]
  color_name              VARCHAR(60),
  stock                   INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  photo_url               TEXT NOT NULL,
  -- Hasil Ekstraksi Otomatis untuk Render 3D (.glb)
  primary_color_hex       VARCHAR(9) NOT NULL,
  secondary_color_hex     VARCHAR(9),
  pattern_texture_url     TEXT,
  texture_mode            VARCHAR(20) NOT NULL DEFAULT 'auto', -- auto | solid | pattern | front_graphic
  texture_scale           NUMERIC(4,2) NOT NULL DEFAULT 2.5,
  created_at              TIMESTAMPTZ DEFAULT NOW()
);
```

*(Catatan: Untuk mode prototipe frontend-only tanpa server PostgreSQL, gunakan format GeoJSON yang identik di `IndexedDB` / `localStorage` dengan struktur objek yang sama persis agar mudah dimigrasi ke backend PostGIS/Supabase kapan saja).*

---

## 6. Struktur Modul & Checklist Kriteria Selesai (*Definition of Done*)

```text
src/
├── dashboard/
│   ├── DashboardMapPage.ts       # Halaman utama setelah login dengan peta Mapbox penuh
│   ├── MapboxStoreLayer.ts       # Render marker GeoJSON toko, clustering, & custom popup
│   ├── CreateStoreModal.ts       # Form buat toko + Mapbox location picker (konversi ke spasial)
│   ├── StoreReviewModal.ts       # Lihat & tambah rating/review toko + auto hitung rata-rata
│   └── ManageProductsModal.ts    # CRUD produk (nama, harga, diskon, ukuran, warna, jumlah, foto) + Live 3D preview
├── utils/
│   ├── spatialConverter.ts       # Helper konversi lat/lng <-> GeoJSON Point & hitung jarak (Haversine)
│   └── imageColorPattern.ts      # Ekstraksi warna dominan & motif kain dari foto ke material .glb
└── store3d/                      # Integrasi ruang Toko Virtual 3D & 10 template .glb dari virtual.md
    ├── StoreVirtualView.ts       # Memuat produk spesifik store_id (atau rak kosong bila belum ada produk)
    └── TeleportFromMap.ts        # Animasi zoom peta + teleportasi masuk & keluar Toko Virtual 3D
```

### Checklist Kriteria Selesai:
- [ ] Setelah login, Dashboard menampilkan **Peta Mapbox GL JS** interaktif sebagai tampilan utama.
- [ ] User dapat membuat toko baru lengkap dengan **gambar toko, nama toko, dan lokasi posisi toko** (dipilih lewat peta/pencarian dan **dikonversi menjadi data spasial GeoJSON/PostGIS Point**).
- [ ] Toko yang baru dibuat **otomatis muncul sebagai marker/pin di peta Mapbox** secara instan.
- [ ] Mengklik pin toko menampilkan **Popup** berisi: **gambar toko, lokasi/alamat spasial, nama toko, jumlah rating, review, dan tombol "Kunjungi Toko"**.
- [ ] Mengklik **"Kunjungi Toko"** memutar animasi teleport masuk ke **Toko Virtual 3D** milik toko tersebut:
  - Menampilkan **rak kosong** apabila toko belum memiliki produk.
  - Menampilkan seluruh produk 3D sesuai kategori apabila toko sudah menambahkan produk.
- [ ] Form Tambah Produk memiliki field lengkap: **kategori (10 jenis pakaian), nama barang, harga, diskon, ukuran, warna, jumlah, dan foto**.
- [ ] Upload foto produk **otomatis mengekstrak warna dan motif kain**, menampilkannya di *Live 3D Preview* pada template `.glb` yang sesuai, dan langsung memajangnya ke rak di Toko Virtual 3D milik toko tersebut.
