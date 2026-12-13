# PRD.md — Product Requirements Document: **Virtualy**

> **Versi:** 1.0 (Pre-Development Baseline)  
> **Nama Produk:** **Virtualy**  
> **Dokumen Terkait:** `AGENTS.md`, `virtual.md`, `landing.md`, `dashboard.md`, `store.md`, `payment.md`, `fitting.md`, `virty.md`

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**Virtualy** adalah platform perdagangan *Online-to-Offline* (O2O) berbasis web 3D untuk **UMKM Fashion Indonesia** yang menggabungkan pengalaman belanja imersif **Toko Virtual 3D**, penemuan toko fisik lewat **Peta Spasial (Mapbox)**, uji coba pakaian langsung lewat **Live AR Fitting Room**, pembayaran otomatis **Midtrans + Voucher Penukaran ke Toko Fisik**, serta asisten cerdas **Virty AI (Function Calling + Suara/Ketikan)**.

### Masalah yang Diselesaikan
1. **Bagi UMKM Fashion:** Membuat toko virtual 3D biasanya mahal dan membutuhkan desainer 3D untuk tiap produk. Di **Virtualy**, penjual cukup mengunggah foto produk biasa → sistem otomatis mengekstrak warna dan motif kain ke dalam **10 template 3D `.glb`** dan memajangnya di toko virtual 3D.
2. **Bagi Pembeli:** Belanja pakaian online sering ragu soal tampilan, ukuran, dan kepercayaan toko. Di **Virtualy**, pembeli dapat melihat lokasi nyata toko di peta spasial, berjalan langsung di butik 3D (mode pagi/malam), mencoba pakaian lewat kamera AR di Fitting Room, membayar otomatis di web, lalu menukarkan Voucher/Resi QR di toko fisik.
3. **Kemudahan Operasional & Pencarian:** Melalui **Virty AI**, pembeli dapat mencari produk/toko terdekat hanya lewat chat/suara, sementara pemilik toko dapat menambah atau mengedit produk tokonya secara instan tanpa proses manual yang rumit.

### Target Keberhasilan (*Success Criteria* MVP)
- Pemilik UMKM dapat mendaftarkan toko spasial & memajang produk 3D pertamanya dari foto biasa dalam waktu `< 3 menit`.
- Transisi Landing Page 3D → Teleport → Simulasi Toko 3D, serta Peta Mapbox → Toko Virtual 3D berjalan lancar tanpa reload penuh.
- Live AR Fitting Room berjalan **100% gratis di browser** (30–60 FPS) tanpa mengirim video ke server.
- Pembayaran Midtrans Sandbox mengubah status pesanan menjadi `paid` secara otomatis (tanpa upload bukti transfer) dan menerbitkan Voucher/Resi QR unik yang hanya bisa ditukarkan **1 kali** di toko tujuan.

---

## 2. Prasyarat Wajib Sebelum Mulai Membangun (Install Project Skills)

Sebelum AI Coding Agent atau developer memulai **Fase 0** dari `AGENTS.md`, jalankan perintah berikut di root direktori proyek untuk menginstal *agent skills* pendukung kualitas desain antarmuka dan implementasi Three.js/WebGL:

```bash
npx skills add anthropics/skills --skill frontend-design
npx skills add CloudAI-X/threejs-skills
```

### Tujuan Pemasangan Kedua Skills:
1. **`frontend-design` (`anthropics/skills`):** Memastikan kualitas desain UI/UX Next.js **Virtualy** rapi, modern, responsif, tidak generik, dan konsisten menerapkan palette (`#CFEFF2`, `#8FCDF3`, `#6FA8E8`, **`#4169E1`**, `#1D3557`) serta tipografi **`Bitter`** + **`Plus Jakarta Sans`**.
2. **`threejs-skills` (`CloudAI-X/threejs-skills`):** Menyediakan panduan *best practice* WebGL & Three.js untuk pencahayaan PBR (mode Pagi/Malam + Bloom), performa rendering 10 template `.glb`, kontrol kamera *mouse-parallax* & First-Person POV, animasi teleportasi, serta overlay 3D AR Fitting Room.

---

## 3. Target Pengguna & Hak Akses (*User Personas & Roles*)

| Peran | Deskripsi | Hak Akses Utama |
|---|---|---|
| **Pengunjung (*Guest*)** | User yang baru membuka halaman depan (`/`). | Menjelajahi Landing Page 3D, berinteraksi dengan maskot Virty, melihat showcase 3 fitur, mengalami animasi teleport, dan mencoba **Simulasi Toko Virtual 3D** (berisi 10 jenis pakaian demo). |
| **Pembeli (*Authenticated User*)** | User yang telah register & login. | Mengakses Dashboard Peta Spasial Mapbox, melihat popup toko & review, teleport ke Toko Virtual 3D mana pun, mencoba baju di **AR Fitting Room**, belanja dengan **Keranjang 3D**, membayar di **Meja Kasir 3D (Midtrans)**, mendapatkan **Voucher/Resi QR**, memberi **Rating & Review**, serta menggunakan **Virty AI (Mode Read/Search seluruh database)**. |
| **Pemilik Toko (*Store Owner / UMKM*)** | User login yang membuat tokonya sendiri di Dashboard. | Memiliki seluruh hak Pembeli **ditambah**: membuat & mengelola profil/lokasi spasial tokonya, **CRUD produk toko** (otomatis warna & motif ke 10 `.glb`), menggunakan **Virty AI (Mode Create/Update/Delete khusus produk tokonya sendiri)**, serta mengakses panel **Verifikasi & Tukar Voucher (Scan QR / Input Kode)**. |

---

## 4. Ringkasan Spesifikasi Fitur (Konsolidasi 7 File MD & `AGENTS.md`)

### A. Identitas Visual, Maskot & Arsitektur (`AGENTS.md`)
- **Palette:** `#CFEFF2` (Ice Mist), `#8FCDF3` (Sky Blue), `#6FA8E8` (Cornflower), **`#4169E1` (Royal Blue — Primary)**, `#1D3557` (Deep Navy), `#FFFFFF` (Pure White). Mendukung penuh **Light Mode** & **Dark Mode**.
- **Tipografi:** **`Bitter`** (font utama: judul/brand) dan **`Plus Jakarta Sans`** (font kedua: body/UI).
- **Maskot Virty:** Burung kecil bulat yang lucu dengan tubuh dominan **Putih (`#FFFFFF`)** dan aksen **`#4169E1`** serta **`#8FCDF3`**.
- **Tech Stack:** **Next.js** (Frontend + Three.js + Mapbox GL JS + MediaPipe WebGL), **Golang** (Core API, Auth JWT, PostGIS, Midtrans, Groq Whisper Proxy, Virty AI Function Calling + RBAC), **Python FastAPI** (Generator `.glb`, `rembg` ekstraksi warna/motif produk, & fallback Static Photo Try-On), dan **Supabase (Managed PostgreSQL + PostGIS + Supabase Storage + Supabase Auth)**.

### B. Matriks Fitur per Modul

| Modul & Rujukan | Fitur Inti yang Wajib Tersedia |
|---|---|
| **1. Landing Page 3D** (`landing.md`) | • Hero WebGL/Three.js dengan kamera bergerak halus mengikuti kursor (*mouse-parallax*).<br>• Section perkenalan maskot **Virty** (animasi idle, menatap kursor, reaksi klik).<br>• Showcase 3 fitur utama: *Virtual Shop*, *Spasial Map (Mapbox)*, & *AI Calling Function*.<br>• Animasi teleportasi berbasis scroll (portal cahaya, FOV warp, partikel) masuk ke **Simulasi Toko Virtual 3D** dengan **10 jenis pakaian sudah ter-display**. |
| **2. Template 3D & Auto-Texture** (`virtual.md`) | • 10 template pakaian `.glb` (*kaos lengan pendek/panjang, celana panjang/pendek, sepatu, rok panjang/pendek, kemeja lengan pendek/panjang, jaket*) dengan UV rapi & material slot terpisah (`mat_fabric_primary`, `mat_hardware`, `mat_sole`).<br>• Arsitektur ruang butik menghadap **jendela kaca panorama besar berpemandangan alam indah** + layout 10 unit rak/podium tanpa menghalangi jendela.<br>• Ekstraksi otomatis warna dominan & motif kain dari foto upload ke model `.glb`. |
| **3. Dashboard Spasial Mapbox** (`dashboard.md`) | • Tampilan utama peta **Mapbox GL JS** setelah login.<br>• Form **Buat Toko** (gambar toko, nama toko, lokasi toko yang dikonversi menjadi **data spasial PostGIS/GeoJSON Point**, rating & review) → pin toko otomatis muncul di peta.<br>• Klik pin → Popup (gambar, alamat spasial, nama, jumlah rating, review, & tombol **"Kunjungi Toko"** → teleport ke toko 3D; tampil **kosong** bila toko belum punya produk).<br>• Form CRUD produk lengkap: *kategori 1–10, nama barang, harga, diskon, ukuran, warna, jumlah/stok, foto* + Live 3D Preview. |
| **4. Pengalaman Toko 3D** (`store.md`) | • **First-Person POV** (`Y=1.65m`) membawa **Keranjang Belanja 3D** di tangan (*walking sway* & *collision*).<br>• Animasi produk terbang masuk ke keranjang + visualisasi **tumpukan item 3D** sesuai warna/motif & **badge angka jumlah** di keranjang.<br>• Sinkronisasi realistis **Light Mode (Pagi Hari: matahari masuk jendela)** vs **Dark Mode (Malam Hari: langit bintang/bulan + track spotlight, LED strip rak, lampu kasir, bloom, refleksi kaca)**.<br>• **Meja Kasir 3D** (ada Virty kasir & penunjuk arah) → taruh keranjang di meja & proses bayar. |
| **5. Fitting Room AR Kamera** (`fitting.md`) | • **Bilik Fitting Room 3D** di dalam toko dengan cermin LED.<br>• **Live AR Virtual Try-On gratis di browser** (`@mediapipe/tasks-vision` `PoseLandmarker` GPU + Three.js overlay 10 template tanpa hanger + *One-Euro Filter* + *Auto-Lighting Match*).<br>• Mendukung **Mix & Match** (Atasan + Bawahan + Sepatu bersamaan), pilih fit ukuran, jepret foto try-on (PNG), masukkan ke keranjang, & **fallback Upload Foto** (via MediaPipe Image / FastAPI) jika tidak ada webcam. |
| **6. Pembayaran Midtrans & Voucher** (`payment.md`) | • Checkout langsung di web lewat **Midtrans Snap (Sandbox)** dengan validasi stok & kalkulasi harga penuh di backend Golang.<br>• Auto-update status (`pending` → `paid`) via **Webhook SHA-512** (idempoten) + fallback endpoint `/sync-status`, sekaligus kurangi stok otomatis.<br>• Terbit otomatis **Digital Voucher / Receipt / Resi (QR Code HMAC + Kode Unik)** + link lokasi toko fisik.<br>• Panel **Verifikasi & Tukar Voucher** (Scan QR / input kode) di Dashboard pemilik toko untuk menandai `redeemed` (anti klaim ganda). |
| **7. Virty AI Assistant** (`virty.md`) | • Floating Virty Widget di Dashboard & Toko 3D.<br>• Input **ketikan** (plus lampiran foto produk) & **suara/mic** via proxy Go ke **Groq Speech-to-Text (`whisper-large-v3-turbo`, free tier)**, dengan fallback **Web Speech API** browser bila key kosong.<br>• **AI Function Calling** ke seluruh database: **Read/Search** (produk, toko spasial terdekat, rating/review, ringkasan DB) untuk semua user; **Create/Update/Delete produk** khusus pemilik toko dengan verifikasi ketat `owner_id` di Golang + refresh live rak 3D & aksi Mapbox. |

---

## 5. Alur Pengguna Utama (*End-to-End User Flows*)

### Alur 1 — Pengunjung Pertama Kali (*Discovery → Simulation → Onboarding*)
```text
Buka `/` (Landing Page Virtualy)
  └─► Gerakkan kursor (Hero 3D parallax) ─► Scroll kenalan dengan Virty (putih-biru)
        └─► Scroll lihat fitur (Virtual Shop, Mapbox, AI Function Calling)
              └─► Scroll akhir / klik Teleport ─► Animasi Portal & Warp
                    └─► Masuk Simulasi Toko 3D (10 jenis pakaian sudah terpajang)
                          └─► Klik Register / Login ─► Masuk `/dashboard`
```

### Alur 2 — Pemilik Toko UMKM (*Create Spatial Store → Populate 3D → Redeem Voucher*)
```text
Login ─► `/dashboard` (Peta Mapbox)
  └─► Klik "+ Buat Toko" (Upload gambar, nama, pilih titik lokasi di peta ─► PostGIS Point)
        └─► Pin toko langsung muncul di Peta Mapbox (Toko 3D awalnya kosong)
              └─► Tambah Produk (via Form Dashboard ATAU Suara Mic / Chat ke Virty AI + foto)
                    └─► FastAPI/Canvas ekstrak warna & motif ─► Tersimpan di DB
                          └─► Otomatis terpajang di rak 3D sesuai kategori (1–10)
                                └─► Saat pembeli datang ke toko fisik:
                                      Buka tab "Verifikasi Voucher" ─► Scan QR / Input Kode
                                            └─► Cocokkan barang ─► Klik "Konfirmasi Tukar" (`redeemed`)
```

### Alur 3 — Pembeli (*Spatial Map → 3D Store → AR Try-On → Midtrans Pay → Claim at Store*)
```text
Login ─► `/dashboard` (Cari toko di Peta Mapbox atau tanya Virty "toko kemeja terdekat")
  └─► Klik Pin Toko ─► Lihat Popup (Gambar, Lokasi, Rating, Review) ─► Klik "Kunjungi Toko"
        └─► Animasi Teleport ─► Masuk Toko 3D (First-Person POV + Keranjang 3D + Pagi/Malam)
              ├─► Klik Baju di Rak ─► "Coba di Fitting Room (AR)" ─► Live Kamera Try-On (Mix & Match)
              └─► Klik "Masukkan ke Keranjang" ─► Animasi terbang & tumpukan di Keranjang 3D
                    └─► Jalan ke Meja Kasir 3D ─► Taruh Keranjang ─► Bayar via Midtrans Snap (Sandbox)
                          └─► Webhook/Sync auto-update `paid` & stok berkurang
                                └─► Terima Digital Voucher/Resi (QR Code + Kode Unik + Rute Toko)
                                      └─► Datang ke toko fisik tukar voucher ─► Beri Rating & Review
```

---

## 6. Batasan Produk, Asumsi & Non-Goals (*Scope & Constraints*)

### A. Batasan Ruang Lingkup (*Out-of-Scope* untuk Versi 1.0 / MVP)
1. **10 Template Pakaian Baku:** Sistem pada v1.0 hanya menggunakan 10 kategori `.glb` standar (belum mendukung upload model 3D `.glb` kustom bebas oleh pemilik toko maupun simulasi fisika kain *real-time cloth simulation* penuh).
2. **Model Pengambilan O2O (Voucher Tukar di Toko):** Pengiriman fisik belum terintegrasi dengan API kurir/ekspedisi pihak ketiga (JNE/J&T/RajaOngkir); transaksi menggunakan mekanisme **Voucher / Receipt / Resi Digital** yang ditukarkan langsung ke lokasi toko fisik.
3. **Mode Pembayaran Sandbox:** Selama fase pengembangan & demo, transaksi menggunakan **Midtrans Sandbox** (tidak memproses uang sungguhan hingga kredensial Production diaktifkan dan diverifikasi).
4. **Keterbatasan Akurasi Live AR Kamera:** Kualitas *overlay* Fitting Room bergantung pada pencahayaan ruangan user dan visibilitas tubuh di kamera; untuk pakaian bawahan/sepatu user harus berada pada jarak yang cukup agar pinggul/kaki terlihat (disediakan panduan otomatis & fallback Upload Foto).
5. **Satu Toko per Pemilik (Default MVP):** Untuk menjaga kesederhanaan UX awal & perintah suara Virty, setiap akun pemilik toko difokuskan pada pengelolaan 1 toko utama terlebih dahulu (skema DB tetap siap diperluas ke multi-toko).

### B. Batasan Teknis, Keamanan & Privasi (*Non-Functional Requirements*)
1. **Keamanan Backend Mutlak (Golang):**
   - Seluruh rahasia (`DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `MIDTRANS_SERVER_KEY`, `GROQ_API_KEY`, `AI_API_KEY`, `JWT_SECRET`) **dilarang keras** terekspos ke frontend Next.js.
   - Harga, diskon, validasi stok checkout, verifikasi **SHA-512 Midtrans Webhook**, dan pengecekan kepemilikan **RBAC Virty (`store.owner_id === user.id`)** wajib dijalankan di backend Golang.
2. **Privasi Kamera Fitting Room:** Video webcam pada mode Live AR diproses **100% lokal di browser** dan *MediaStream* wajib dihentikan total (`track.stop()`) setiap kali user keluar dari Fitting Room.
3. **Target Performa WebGL:** Setiap file template `.glb` dijaga ringan (`< 500 KB`, low-poly rapi), resource Three.js wajib di-*dispose* saat berpindah halaman, dan loop render toko utama dijeda saat mode kamera AR aktif agar tetap lancar di laptop standar maupun smartphone.
4. **Ketersediaan Token Pihak Ketiga:** Aplikasi harus tetap memiliki *graceful fallback* yang informatif bila token eksternal (`NEXT_PUBLIC_MAPBOX_TOKEN`, `GROQ_API_KEY`, `MIDTRANS_SERVER_KEY`) belum diisi di `.env` saat pengujian lokal.

---

## 7. Urutan Eksekusi Pembangunan

Setelah menjalankan kedua perintah instalasi skills pada **Bagian 2**, ikuti panduan teknis dan urutan **Fase 0 hingga Fase 8** yang tertulis secara rinci di **`AGENTS.md`**:
1. **Fase 0:** Setup monorepo (Next.js + Golang + FastAPI + Supabase PostGIS & Storage), Design System Virtualy, & Auth.
2. **Fase 1 (`virtual.md`):** 10 template `.glb` + `virty_mascot.glb` + FastAPI ekstraksi warna/motif + ruang butik 3D.
3. **Fase 2 (`dashboard.md`):** Dashboard Mapbox Spasial, buat toko, popup + teleport, & CRUD produk.
4. **Fase 3 (`store.md`):** First-Person POV, Keranjang 3D, mode Pagi/Malam realistis, & Meja Kasir 3D.
5. **Fase 4 (`payment.md`):** Midtrans Snap Sandbox, Webhook/Sync auto-paid, & Voucher/Resi penukaran.
6. **Fase 5 (`fitting.md`):** Bilik Fitting Room 3D & Live AR Camera Virtual Try-On gratis.
7. **Fase 6 (`virty.md`):** Virty AI Function Calling (RBAC) + Mic Groq Whisper STT (fallback Web Speech API).
8. **Fase 7 (`landing.md`):** Landing Page 3D + Mouse Parallax + Virty Intro + Teleport ke Simulasi Toko 3D.
9. **Fase 8:** Pengujian *End-to-End* seluruh alur pengguna & verifikasi build.
