# PRD.md — Product Requirements Document: **Virtualy**

> **Versi:** 1.0 (Final MVP)  
> **Nama Produk:** **Virtualy**  
> **Dokumen Terkait:** `README.md`, `AGENTS.md`, `virtual.md`, `landing.md`, `dashboard.md`, `store.md`, `payment.md`, `fitting.md`, `virty.md`

---

## 1. Ringkasan Eksekutif & Tujuan Produk

**Virtualy** adalah platform perdagangan *Online-to-Offline* (O2O) berbasis web 3D untuk **UMKM Fashion Indonesia** yang menggabungkan pengalaman belanja imersif **Toko Virtual 3D**, penemuan toko fisik lewat **Peta Spasial 3D (`MapLibre GL JS`)**, uji coba pakaian langsung lewat **Live AR & Photo Fitting Room**, pembayaran otomatis **Midtrans + Voucher Penukaran ke Toko Fisik**, analitik penjualan, serta asisten cerdas **Virty AI (Function Calling + Suara/Ketikan)**.

### Masalah yang Diselesaikan
1. **Bagi UMKM Fashion:** Membuat toko virtual 3D biasanya mahal dan membutuhkan desainer 3D untuk tiap produk. Di **Virtualy**, penjual cukup mengunggah foto produk biasa → sistem otomatis mengekstrak warna dan motif kain ke dalam **10 template 3D `.glb`** dan memajangnya di toko virtual 3D, lengkap dengan **Desain Toko 3D** dan **Analitik Penjualan**.
2. **Bagi Pembeli:** Belanja pakaian online sering ragu soal tampilan, ukuran, dan kepercayaan toko. Di **Virtualy**, pembeli dapat melihat lokasi nyata toko di peta spasial, berjalan langsung di butik 3D (mode pagi/malam), mencoba pakaian lewat kamera AR atau unggah foto di Fitting Room, membayar otomatis di web, lalu menukarkan Voucher/Resi QR di toko fisik.
3. **Kemudahan Operasional & Pencarian:** Melalui **Virty AI** (dilengkapi peluncur **VirtyGaze** yang matanya mengikuti kursor), pembeli dapat mencari produk/toko terdekat hanya lewat chat/suara, sementara pemilik toko dapat menambah atau mengedit produk tokonya secara instan tanpa proses manual yang rumit.

### Target Keberhasilan (*Success Criteria* MVP)
- Pemilik UMKM dapat mendaftarkan toko spasial & memajang produk 3D pertamanya dari foto biasa dalam waktu `< 3 menit`.
- Transisi Landing Page 3D (Splash Screen → Hero → awan & burung → Simulasi Butik 3D), serta Peta Spasial → Toko Virtual 3D berjalan lancar tanpa reload penuh.
- Live AR Fitting Room berjalan **100% gratis di browser** tanpa mengirim stream video ke server.
- Pembayaran Midtrans Sandbox mengubah status pesanan menjadi `paid` secara otomatis (tanpa upload bukti transfer) dan menerbitkan Voucher/Resi QR unik yang hanya bisa ditukarkan **1 kali** di toko tujuan.

---

## 2. Prasyarat Wajib Sebelum Mulai Membangun (*Agent Skills*)

Sebelum AI Coding Agent atau developer memulai pengembangan, jalankan perintah berikut di root direktori proyek untuk menginstal *agent skills* pendukung kualitas desain antarmuka dan implementasi Three.js/WebGL:

```bash
npx skills add anthropics/skills --skill frontend-design
npx skills add CloudAI-X/threejs-skills
```

### Tujuan Pemasangan Kedua Skills:
1. **`frontend-design` (`anthropics/skills`):** Memastikan kualitas desain UI/UX Next.js **Virtualy** rapi, modern, responsif, tidak generik, dan konsisten menerapkan palette (`#CFEFF2`, `#8FCDF3`, `#6FA8E8`, **`#4169E1`**, `#1D3557`) serta tipografi **`Bitter`** + **`Poppins`**.
2. **`threejs-skills` (`CloudAI-X/threejs-skills`):** Menyediakan panduan *best practice* WebGL & Three.js untuk pencahayaan PBR (mode Pagi/Malam + Bloom), performa rendering 10 template `.glb`, kontrol kamera *mouse-parallax* & First-Person POV, animasi teleportasi, serta overlay 3D AR Fitting Room.

---

## 3. Target Pengguna & Hak Akses (*User Personas & Roles*)

| Peran | Deskripsi | Hak Akses Utama |
|---|---|---|
| **Pengunjung (*Guest*)** | User yang baru membuka halaman depan (`/`). | Menjelajahi Landing Page 3D (Splash Screen, Hero 3D, transisi awan & burung, perkenalan Virty, bab fitur, Footer Ilustratif) dan mencoba **Simulasi Toko Virtual 3D (`/simulation`)** yang berisi 10 jenis pakaian demo. |
| **Pembeli (*Authenticated User*)** | User yang telah register & login. | Mengakses Dashboard Peta Spasial 3D (`MapLibre GL JS`), melihat popup toko & review, masuk ke Toko Virtual 3D mana pun (`/simulation/[storeName]`), mencoba baju di **AR/Photo Fitting Room**, belanja dengan **Keranjang 3D**, membayar di **Meja Kasir 3D (Midtrans)**, memantau **Pesanan & Voucher (`/pesanan`)**, memberi **Rating & Review**, serta menggunakan **Virty AI (Mode Read/Search & navigasi UI)**. |
| **Pemilik Toko (*Store Owner / UMKM*)** | User login yang membuat tokonya sendiri di Dashboard. | Memiliki seluruh hak Pembeli **ditambah**: membuat & mengelola profil/lokasi spasial tokonya (maks. 1 toko aktif), mengubah **Desain Toko 3D**, **CRUD produk toko** (wajib foto & ukuran, otomatis warna & motif ke 10 `.glb`), memantau **Analitik Penjualan (`/profile`)**, menggunakan **Virty AI (Mode Create/Update/Delete khusus produk tokonya sendiri)**, serta mengakses halaman **Verifikasi & Tukar Voucher (`/dashboard/voucher`)**. |

---

## 4. Ringkasan Spesifikasi Fitur (Konsolidasi 7 File MD & `AGENTS.md`)

### A. Identitas Visual, Maskot & Arsitektur (`AGENTS.md`)
- **Palette:** `#CFEFF2` (Ice Mist), `#8FCDF3` (Sky Blue), `#6FA8E8` (Cornflower), **`#4169E1` (Royal Blue — Primary)**, `#1D3557` (Deep Navy), `#FFFFFF` (Pure White). Mendukung penuh **Light Mode** & **Dark Mode**.
- **Tipografi:** **`Bitter`** (`--font-brand` untuk logo & judul) dan **`Poppins`** (`--font-poppins` untuk antarmuka/body).
- **Maskot Virty:** Burung kecil bulat yang lucu dengan tubuh dominan **Putih (`#FFFFFF`)** dan aksen **`#4169E1`** serta **`#8FCDF3`**.
- **Tech Stack:** **Next.js 15** (Frontend + Three.js + Framer Motion + MapLibre GL JS + MediaPipe WebGL + Spotlight Onboarding Tour), **Golang `net/http` + `pgx/v5`** (Core API, Auth JWT/JWKS, PostGIS, Desain Toko, Analitik, Signed Upload Cloudinary, Midtrans, Groq Whisper STT Proxy, Virty AI Function Calling + RBAC), **Python FastAPI** (Generator `.glb` & `POST /vision/extract-garment` berbasis OpenCV/Pillow/scikit-learn), dan **Supabase (Managed PostgreSQL + PostGIS + Supabase Storage + Supabase Auth)**.

### B. Matriks Fitur per Modul

| Modul & Rujukan | Fitur Inti yang Tersedia |
|---|---|
| **1. Landing Page 3D** (`landing.md`) | • Splash Screen Royal Blue + Navbar kapsul kaca (logo `virtualy.` dengan titik `#8FCDF3`, kontrol audio, ikon matahari/bulan, tombol Masuk).<br>• Hero WebGL/Three.js dengan kamera bergerak halus mengikuti kursor (*mouse-parallax*).<br>• Transisi **awan & kawanan burung** saat *scroll* menuju bab cerita fitur, perkenalan **Virty**, etalase pembeli/pemilik, pratinjau Fitting & Pickup Pass, hingga **Footer Ilustratif** (Virty di atap).<br>• Peluncur **VirtyGaze** dengan mata melacak kursor + pil `"Tanya Virty"` serta tautan ke **Simulasi Butik 3D (`/simulation`)** berisi **10 jenis pakaian**. |
| **2. Template 3D & Auto-Texture** (`virtual.md`) | • 10 template pakaian `.glb` (*kaos lengan pendek/panjang, celana panjang/pendek, sepatu, rok panjang/pendek, kemeja lengan pendek/panjang, jaket*) dengan UV rapi & material slot terpisah (`mat_fabric_primary`, `mat_hardware`, `mat_sole`).<br>• Arsitektur ruang butik menghadap **jendela kaca panorama besar berpemandangan alam indah** + layout 10 unit rak/podium tanpa menghalangi jendela.<br>• Ekstraksi otomatis warna dominan & motif kain dari foto upload ke model `.glb` via Canvas lokal (`imageColorPattern.ts`) / FastAPI OpenCV. |
| **3. Dashboard Spasial 3D** (`dashboard.md`) | • Tampilan utama peta **MapLibre GL JS** (*3D buildings*, pencarian nama/alamat, filter **Kab/Kota Indonesia**, tombol **Lokasi Saya**, **Terdekat**, dan *segmented filter* **Rating**).<br>• Sidebar dengan strip langit **VirtyFlight** (matahari di Light Mode, bulan sabit + bintang di Dark Mode).<br>• Drawer **Buat/Ubah Profil Toko** (`ImageCropper` 16:9, warna fasad pin peta, lokasi PostGIS Point, maks. 1 toko aktif/akun).<br>• Popup Pin Toko + tombol **Kunjungi Toko** → masuk `/simulation/[storeName]`.<br>• **Spotlight Onboarding Tour** (memandu peta, filter, daftar toko, akun, Virty AI) beserta tur khusus di modal/drawer. |
| **4. Pengalaman Toko 3D** (`store.md`) | • **First-Person POV** (`Y=1.65m`) + pathfinding A\* & collision membawa **Keranjang Belanja 3D** berisi tumpukan item.<br>• Sinkronisasi realistis **Light Mode (Pagi)** vs **Dark Mode (Malam: langit bintang/bulan, track spotlight, LED rak, lampu kasir, bloom)**.<br>• **Desain Toko 3D** (`StoreDesigner`): preset interior, logo papan nama (`ImageCropper` 1:1), tagline, palet warna, lantai, lampu, dan pemandangan jendela.<br>• **Tambah Produk** (`ProductStudio`): foto wajib + `ImageCropper` 4:3, warna/motif otomatis dari foto, ukuran wajib, kategori 1–10, harga, diskon, stok + Pratinjau 3D.<br>• **Meja Kasir 3D** dengan Virty kasir → buka drawer checkout (`CashierCheckout`) & bayar. |
| **5. Fitting Room AR & Foto** (`fitting.md`) | • **Bilik Fitting Room 3D** di dalam toko dengan cermin LED (`TryOnExperience` pada `/simulation/[storeName]/tryon`).<br>• **Live AR Kamera gratis di browser** (`/tryon/camera`: `@mediapipe/tasks-vision` `PoseLandmarker` GPU + Three.js overlay + *One-Euro Filter*, Mix & Match Atasan + Bawahan + Sepatu, simpan foto PNG).<br>• **Mode Upload Foto (`/tryon/photo`)** + fitur opsional **Foto HD** (`/api/tryon-photo` via OpenAI) bila diaktifkan di server. |
| **6. Pembayaran Midtrans, Voucher & Analitik** (`payment.md`) | • Checkout langsung lewat **Midtrans Snap (Sandbox)** dengan data penerima ambil di toko, validasi stok, dan kalkulasi harga penuh di backend Go.<br>• Auto-update status (`pending` → `paid`) via **Webhook SHA-512** (idempoten) + `/api/v1/orders/{code}/sync-status` & pengurangan stok atomik.<br>• Terbit otomatis **Digital Voucher / Resi (QR Code HMAC + Kode Unik)** di `/pesanan` & `/pesanan/[code]`.<br>• Halaman **Verifikasi & Tukar Voucher (`/dashboard/voucher`)** untuk pemilik toko (`redeem` sekali pakai) serta **Analitik Penjualan** di `/profile`. |
| **7. Virty AI Assistant** (`virty.md`) | • Peluncur **VirtyGaze** dengan mata melacak kursor di seluruh halaman utama (`/dashboard`, `/simulation`, `/tryon`, `/pesanan`, `/dashboard/voucher`, `/profile`).<br>• Input **ketikan**, **lampiran foto produk**, & **suara/mic** (**Groq Whisper `whisper-large-v3-turbo`** via Go proxy atau fallback **Web Speech API** browser), serta memori riwayat lintas perangkat (`virty_messages`).<br>• **AI Function Calling** terautentikasi (`owner_id` ketat untuk aksi ubah/hapus toko & produk), *streaming* SSE, *ui_actions*, dan **Spotlight Tour** di dalam panel chat Virty. |

---

## 5. Alur Pengguna Utama (*End-to-End User Flows*)

### Alur 1 — Pengunjung Pertama Kali (*Discovery → Simulation → Onboarding*)
```text
Buka `/` (Landing Page Virtualy + Splash Screen Royal Blue)
  └─► Gerakkan kursor (Hero 3D parallax) ─► Scroll lewati awan & burung + kenalan dengan Virty
        └─► Scroll lihat fitur (Alur, Etalase, Fitting, Pickup Pass, Virty AI)
              └─► Klik "Jelajahi Toko Virtual" / "Simulasi 3D"
                    └─► Masuk `/simulation` (10 jenis pakaian sudah terpajang)
                          └─► Klik Register / Login ─► Masuk `/dashboard`
```

### Alur 2 — Pemilik Toko UMKM (*Create Spatial Store → Populate 3D → Redeem Voucher*)
```text
Login ─► `/dashboard` (Peta Spasial MapLibre)
  └─► Klik "+ Buat toko" (Potong gambar 16:9, nama, pilih titik lokasi di peta ─► PostGIS Point)
        └─► Pin toko langsung muncul di peta (Toko 3D awalnya kosong; maks. 1 toko aktif/akun)
              └─► Tambah Produk (lewat Form Studio + potong foto 4:3 ATAU chat/suara ke Virty AI + foto)
                    └─► Canvas/Vision ekstrak warna & motif otomatis ─► Tersimpan di DB
                          └─► Otomatis terpajang di rak 3D sesuai kategori (1–10) & Desain Toko 3D
                                └─► Saat pembeli datang ke toko fisik:
                                      Buka `/dashboard/voucher` ─► Input / Verifikasi Kode
                                            └─► Cocokkan barang ─► Klik "Konfirmasi Tukar" (`redeemed`)
```

### Alur 3 — Pembeli (*Spatial Map → 3D Store → AR Try-On → Midtrans Pay → Claim at Store*)
```text
Login ─► `/dashboard` (Cari toko di Peta MapLibre, filter Kab/Kota/Rating/Terdekat, atau tanya Virty)
  └─► Klik Pin Toko ─► Lihat Popup (Gambar, Lokasi, Rating, Review) ─► Klik "Kunjungi Toko"
        └─► Masuk `/simulation/[storeName]` (First-Person POV + Keranjang 3D + Pagi/Malam)
              ├─► Klik Baju di Rak ─► "Coba di Ruang Coba" ─► `/tryon/camera` atau `/tryon/photo`
              └─► Klik "Masukkan ke Keranjang" ─► Tumpukan item muncul di Keranjang 3D
                    └─► Jalan ke Meja Kasir 3D ─► Isi nama & WhatsApp ─► Bayar via Midtrans Snap (Sandbox)
                          └─► Webhook/Sync auto-update `paid` & stok berkurang
                                └─► Cek `/pesanan` & `/pesanan/[code]` (QR Voucher + Kode Unik + Rute Toko)
                                      └─► Datang ke toko fisik tukar voucher ─► Beri Rating & Review
```

---

## 6. Batasan Produk, Asumsi & Non-Goals (*Scope & Constraints*)

### A. Batasan Ruang Lingkup (*Out-of-Scope* untuk Versi 1.0 / MVP)
1. **10 Template Pakaian Baku:** Sistem pada v1.0 hanya menggunakan 10 kategori `.glb` standar (belum mendukung upload model 3D `.glb` kustom bebas oleh pemilik toko maupun simulasi fisika kain *real-time cloth simulation* penuh).
2. **Model Pengambilan O2O (Voucher Tukar di Toko):** Pengiriman fisik belum terintegrasi dengan API kurir logistik/ongkir pihak ketiga (JNE/J&T/RajaOngkir); transaksi menggunakan mekanisme **Voucher / Receipt / Resi Digital** yang ditukarkan langsung ke lokasi toko fisik.
3. **Mode Pembayaran Sandbox:** Selama fase pengembangan & demo, transaksi menggunakan **Midtrans Sandbox** (tidak memproses uang sungguhan hingga kredensial Production diaktifkan dan diverifikasi).
4. **Keterbatasan Akurasi Live AR Kamera:** Kualitas *overlay* Fitting Room bergantung pada pencahayaan ruangan user dan visibilitas tubuh di kamera; untuk pakaian bawahan/sepatu user harus berada pada jarak yang cukup agar pinggul/kaki terlihat (disediakan panduan otomatis & fallback `/tryon/photo`).
5. **Satu Toko Aktif per Pemilik:** Ditegakkan di level database (`stores_one_active_per_owner` pada migrasi `0008_store_limit.sql`) dan backend Go agar pengelolaan katalog dan perintah Virty tetap fokus.

### B. Batasan Teknis, Keamanan & Privasi (*Non-Functional Requirements*)
1. **Keamanan Backend Mutlak (Golang):**
   - Seluruh rahasia (`DATABASE_URL`, `SUPABASE_JWT_SECRET`, `VOUCHER_HMAC_SECRET`, `MIDTRANS_SERVER_KEY`, `GROQ_API_KEY`, `AI_API_KEY`, `CLOUDINARY_API_SECRET`, dan `OPENAI_API_KEY` di server Next.js) **dilarang keras** terekspos ke klien browser.
   - Harga, diskon, validasi stok checkout, verifikasi **SHA-512 Midtrans Webhook**, dan pengecekan kepemilikan **RBAC Virty (`store.owner_id === user.id`)** wajib dijalankan di backend Golang.
2. **Privasi Kamera Fitting Room:** Video webcam pada mode Live AR diproses **100% lokal di browser** dan *MediaStream* wajib dihentikan total (`track.stop()`) setiap kali user keluar dari Fitting Room.
3. **Target Performa WebGL:** Setiap file template `.glb` dijaga ringan (`< 500 KB`, low-poly rapi), resource Three.js wajib di-*dispose* saat berpindah halaman, dan loop render toko utama dijeda saat mode kamera AR aktif agar tetap lancar di laptop standar maupun smartphone.
4. **Ketersediaan Token Pihak Ketiga:** Aplikasi tetap memiliki *graceful fallback* informatif bila token eksternal (`NEXT_PUBLIC_MAPBOX_TOKEN`, `GROQ_API_KEY`, `MIDTRANS_SERVER_KEY`, `OPENAI_API_KEY`) belum diisi saat pengujian lokal.

---

## 7. Referensi Implementasi

Seluruh fase 0 hingga fase 8 telah diimplementasikan sesuai dokumen teknis di **`AGENTS.md`**, `virtual.md`, `dashboard.md`, `store.md`, `payment.md`, `fitting.md`, `virty.md`, dan `landing.md`, dengan ringkasan cepat arsitektur dan cara menjalankan di **`README.md`**.
