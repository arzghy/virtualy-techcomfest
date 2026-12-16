# Virtualy

> Platform perdagangan *Online-to-Offline* (O2O) berbasis web 3D untuk **UMKM Fesyen Indonesia** — menghubungkan penemuan toko fisik di peta spasial 3D, pengalaman berbelanja di butik virtual 3D, Live AR & Photo Fitting Room, pembayaran Midtrans Snap dengan Voucher QR ambil di toko, hingga asisten Virty AI.

![Next.js](https://img.shields.io/badge/Next.js-15.5-0D1829?style=for-the-badge&logo=nextdotjs)
![Go](https://img.shields.io/badge/Go-1.22%2B-4169E1?style=for-the-badge&logo=go)
![Python FastAPI](https://img.shields.io/badge/FastAPI-Python%203.11%2B-1D3557?style=for-the-badge&logo=fastapi)
![Three.js](https://img.shields.io/badge/Three.js-WebGL%203D-4169E1?style=for-the-badge&logo=threedotjs)
![MapLibre](https://img.shields.io/badge/MapLibre-Spatial%203D-6FA8E8?style=for-the-badge)
![Supabase](https://img.shields.io/badge/Supabase-PostGIS%20%26%20Auth-1D3557?style=for-the-badge&logo=supabase)

![Virtualy Hero 3D — Butik Virtual UMKM Indonesia](docs/screenshots/01-landing-hero.jpg)

---

## Pratinjau Tampilan Web

| Dashboard Peta Spasial & Panduan Interaktif | Tanya Virty AI & Katalog Interaktif |
|---|---|
| ![Dashboard Peta Spasial 3D](docs/screenshots/06-dashboard-map.jpg) | ![Showcase Virty AI](docs/screenshots/03-landing-virty.jpg) |

| Pesan Online, Ambil di Toko (Pickup Pass) | Transisi Awan & Burung ke Butik 3D |
|---|---|
| ![Pickup Pass Virtualy](docs/screenshots/02-landing-pickup.jpg) | ![Transisi Awan dan Burung](docs/screenshots/04-landing-clouds.jpg) |

| Footer Ilustratif & Maskot Virty |
|---|
| ![Footer Ilustratif Virtualy](docs/screenshots/05-landing-footer.jpg) |

---

## Fitur Utama

### 1. Landing Page 3D & Simulasi Butik (`/`)
- **Splash Screen Royal Blue** animatif dengan logo `virtualy.` (`#FFFFFF` + titik `#8FCDF3`) dan musik latar butik (*auto-play* & kontrol di navbar).
- **Navbar Kapsul Kaca (*Glassmorphism*):** logo `virtualy.`, tautan bab cerita, tombol audio, pengalih tema **Pagi/Malam** (ikon matahari/bulan), serta tombol **Masuk**.
- **Hero 3D WebGL (`Three.js`):** butik virtual 3D berlatar biru lembut dengan *mouse-parallax camera* dan transisi **awan + kawanan burung** saat *scroll* menuju bagian fitur.
- **Cerita Fitur & Demo Interaktif:** alur *Cari toko → Coba gaya → Ambil langsung*, etalase pembeli/pemilik toko, pratinjau Fitting 3D, Pickup Pass (`VL-24K8-7M`), chat contoh **Virty**, hingga **Footer Ilustratif** lengkap dengan maskot Virty di atap.
- **Peluncur VirtyGaze:** kepala Virty dengan mata yang melacak arah kursor dan pil kaca *"Tanya Virty"*.
- **Simulasi Butik 3D (`/simulation`):** toko virtual siap jelajah berisi **10 template pakaian 3D `.glb`** lengkap.

### 2. Dashboard Peta Spasial 3D (`/dashboard`)
- **Peta Spasial (`MapLibre GL JS` + `PostGIS`):** menampilkan seluruh pin toko UMKM lokal di Indonesia lengkap dengan bangunan 3D, pencarian toko/alamat, combobox **Kab/Kota Indonesia**, tombol **Lokasi Saya**, dan filter **Terdekat** / **Rating** (`Semua | 4,0+ | 4,5+`) bergaya *segmented control*.
- **Sidebar & Strip Langit `VirtyFlight`:** maskot Virty dengan transisi **matahari di mode pagi** dan **bulan sabit + bintang di mode malam**.
- **Buat / Ubah Profil Toko (`CreateStoreDrawer`):** maksimal **1 toko aktif per pengguna** (`stores_one_active_per_owner`), lengkap dengan `ImageCropper` (16:9), pemilih warna fasad pin peta, pencarian alamat, dan pin mini-map.
- **Popup Pin Toko:** foto, alamat spasial, rata-rata rating & ulasan pembeli, tombol edit profil / buka **Desain Toko 3D**, serta tombol **Kunjungi Toko** untuk masuk ke butik 3D toko tersebut.

### 3. Toko Virtual 3D & Studio Desain (`/simulation/[storeName]`)
- **10 Template Pakaian 3D (`.glb`):** kaos lengan pendek/panjang, celana panjang/pendek, sepatu, rok panjang/pendek, kemeja lengan pendek/panjang, dan jaket dengan slot material terpisah (`mat_fabric_primary`, `mat_hardware`, `mat_sole`).
- **First-Person POV & Keranjang 3D:** berjalan di butik dengan `WASD` / tombol arah / joystick sentuh (dengan pathfinding & deteksi tabrakan), membawa keranjang belanja 3D di tangan yang menumpuk item sesuai warna/motif produk yang dipilih.
- **Mode Pagi & Malam Realistis:** pencahayaan alami jendela panorama di mode terang, serta suasana malam lengkap dengan lampu butik, LED rak, cermin menyala, dan pantulan hangat di mode gelap.
- **Desain Toko 3D (`StoreDesigner`):** pemilik toko dapat menyesuaikan preset butik, papan nama & logo (`ImageCropper` 1:1), *tagline*, warna dinding/lantai/aksen/rangka rak, gaya lantai, suasana lampu, dan pemandangan jendela yang langsung tersimpan per toko (`stores.theme`).
- **Tambah Produk (`ProductStudio`):** foto produk wajib diunggah + dipotong (`ImageCropper` 4:3); sistem otomatis mengekstrak warna dominan, sekunder, dan motif kain (tanpa input warna manual) ke model 3D, bersama nama, kategori rak, harga, diskon, stok, dan daftar ukuran wajib.

### 4. Fitting Room AR & Foto (`/simulation/[storeName]/tryon`)
- **Mode Kamera Live AR (`/tryon/camera`):** pelacakan pose tubuh (`@mediapipe/tasks-vision` `PoseLandmarker` GPU + `One-Euro Filter` + overlay Three.js) berjalan **100% lokal di browser** tanpa mengirim stream video ke server, mendukung *mix & match* atasan, bawahan, sepatu, serta simpan foto PNG.
- **Mode Upload Foto (`/tryon/photo`):** alternatif pratinjau pakaian 3D di atas foto statis pengguna, ditambah tombol opsional **Foto HD** (`/api/tryon-photo`) jika `OPENAI_API_KEY` terkonfigurasi di server Next.js.

### 5. Pembayaran Midtrans, Voucher QR & Profil Penjualan
- **Kasir 3D (`CashierCheckout`):** ringkasan belanja, data kontak ambil di toko (nama penerima, WhatsApp, catatan), dan pembayaran langsung via **Midtrans Snap Sandbox**.
- **Webhook & Sinkronisasi Idempoten:** backend memverifikasi tanda tangan SHA-512 webhook Midtrans (dan menyediakan `/api/v1/orders/{code}/sync-status`), mengurangi stok atomik, lalu menerbitkan **Voucher QR bertanda tangan HMAC**.
- **Pesanan & Penukaran Voucher:** halaman **`/pesanan`** & **`/pesanan/[code]`** untuk pembeli memantau status serta QR pengambilan, serta **`/dashboard/voucher`** untuk pemilik toko memindai / memverifikasi / menukar kode voucher (`redeem` sekali pakai).
- **Profil & Analitik Penjualan (`/profile`):** ringkasan akun dan laporan omzet harian serta produk terlaris toko (`GET /api/v1/stores/{storeID}/analytics`).

### 6. Virty AI Assistant & Panduan Interaktif (*Onboarding Tour*)
- **Virty AI (`VirtyWidget` + `VirtyGaze`):** hadir di Dashboard, Toko 3D, Try-On, Pesanan, Voucher, dan Profil dengan kepala **Virty** yang matanya mengikuti kursor di dekatnya. Mendukung:
  - Chat teks & *streaming* SSE (`/api/v1/virty/chat/stream`) dengan riwayat lintas perangkat (`virty_messages`),
  - Input suara lewat proxy Go ke **Groq Whisper STT (`whisper-large-v3-turbo`)** atau fallback **Web Speech API** browser,
  - Lampiran foto pakaian untuk langsung dibuat/diperbarui menjadi produk 3D oleh pemilik toko,
  - *Function calling* terotomasi (cari toko/produk, filter peta berdasarkan wilayah, jalan ke rak/kasir/ruang coba dengan pathfinding A\*, tambah ke keranjang, tukar voucher, kelola produk khusus `owner_id`, serta logout).
- **Panduan Spotlight Interaktif:** tur langkah demi langkah (`Lanjut`, `Kembali`, `Lewati`, tombol `?` putar ulang) tersedia di Dashboard, Simulasi 3D, Pesanan, Voucher, Profil, serta di dalam 5 panel aksi utama (**Virty AI**, **Desain Toko 3D**, **Tambah Produk**, **Profil Toko**, dan **Checkout Kasir**).

---

## Arsitektur Sistem & Tech Stack

### Flowchart Arsitektur Sistem

```mermaid
flowchart LR
  User["Pengguna (Browser Desktop & Mobile)"]
  Frontend["Next.js 15 Frontend\nThree.js + MapLibre GL + MediaPipe AR + Framer Motion"]
  NextAPI["Next.js Server Route\nAuth Session Guard + Foto HD /api/tryon-photo"]
  GoAPI["Backend Core API\nGo 1.22 net/http + pgx/v5 + JWT/JWKS"]
  Vision["Vision Service\nPython FastAPI + OpenCV + scikit-learn + Generator .glb"]
  DB["Supabase\nPostgreSQL PostGIS + Auth Google/Email + Storage"]
  CDN["Cloudinary CDN\nSigned Upload Gambar"]
  Midtrans["Midtrans Snap Sandbox\nPembayaran + Webhook SHA-512"]
  AI["Provider AI & Suara\nOpenAI / Gemini + Groq Whisper STT"]

  User --> Frontend
  Frontend -->|"HTTPS + Bearer JWT"| GoAPI
  Frontend -->|"Session & Foto HD opsional"| NextAPI
  Frontend -->|"Ekstraksi lokal HTML5 Canvas & Pose AR"| Frontend
  GoAPI -->|"SQL Spasial & Transaksi"| DB
  GoAPI -->|"Sign Upload"| CDN
  GoAPI -->|"Snap Token & Sync Status"| Midtrans
  Midtrans -->|"Webhook SHA-512"| GoAPI
  GoAPI -->|"Function Calling & Transkripsi STT"| AI
  Vision -->|"Ekspor 10 Template .glb & Ekstraksi"| Frontend
```

### Alur Kerja Web (*End-to-End*)

```mermaid
flowchart TD
  Landing["1. Landing Page 3D (/)\nSplash Screen -> Hero 3D -> Awan & Burung -> Simulasi (/simulation)"]
  Auth["2. Autentikasi (/login & /register)\nGoogle OAuth atau Email via Supabase Auth"]
  Dashboard["3. Dashboard Peta Spasial 3D (/dashboard)\nMapLibre GL JS + Lokasi Saya + Filter Kab/Kota/Terdekat/Rating"]

  Landing -->|"Jelajahi atau Masuk"| Auth
  Auth --> Dashboard

  Dashboard -->|"Alur Pembeli"| PinToko["Pilih Pin Toko & Baca Ulasan"]
  PinToko -->|"Kunjungi Toko"| Store3D["Masuk Butik 3D (/simulation/nama-toko)\nFirst-Person POV + Mode Pagi/Malam"]
  Store3D --> TryOn["Fitting Room AR / Foto (/tryon)\nMix & Match + Snapshot PNG"]
  TryOn --> Cart["Tambah ke Keranjang 3D & Ke Kasir"]
  Store3D --> Cart
  Cart --> Checkout["Bayar Midtrans Snap & Isi Kontak WA"]
  Checkout --> Orders["Terima Voucher QR (/pesanan/kode)"]
  Orders --> Claim["Ambil Barang di Toko Fisik & Beri Rating"]

  Dashboard -->|"Alur Pemilik Toko"| CreateStore["Buat / Ubah Profil Toko\nCrop 16:9 + Titik PostGIS (Maks 1 Toko Aktif)"]
  CreateStore --> Studio["Tambah Produk (/ProductStudio atau Virty AI)\nFoto 4:3 Wajib -> Auto Warna & Motif .glb + Desain Toko 3D"]
  Studio --> Redeem["Verifikasi & Tukar Voucher (/dashboard/voucher)\nScan / Input Kode -> Redeem 1x Pakai"]
  Redeem --> Analytics["Analitik Penjualan & Produk Terlaris (/profile)"]
```

### Alur Pembayaran Midtrans & Penukaran Voucher QR

```mermaid
sequenceDiagram
  actor Pembeli
  participant Web as Frontend Kasir 3D
  participant Go as Backend Go API
  participant Midtrans as Midtrans Snap
  actor Kasir as Pemilik Toko

  Pembeli->>Web: Klik Bayar sekarang (nama & WhatsApp)
  Web->>Go: POST /api/v1/orders/checkout
  Go->>Go: Validasi stok & hitung diskon/total server-side
  Go->>Midtrans: Buat transaksi Snap Sandbox
  Midtrans-->>Go: snap_token
  Go-->>Web: Order pending + snap_token
  Web->>Pembeli: Buka popup Midtrans Snap
  Pembeli->>Midtrans: Selesaikan pembayaran (QRIS/VA/e-Wallet)
  Midtrans->>Go: POST /api/v1/payments/midtrans-webhook (SHA-512)
  Go->>Go: Set status paid, kurangi stok atomik, terbitkan Voucher QR HMAC
  Web->>Go: Sync / muat /pesanan/[code]
  Pembeli->>Kasir: Tunjukkan kode atau QR Voucher saat ambil barang
  Kasir->>Go: POST /api/v1/vouchers/verify & /redeem
  Go-->>Kasir: Voucher terkunci (redeemed)
```

| Lapisan | Teknologi Aktual | Peran Utama |
|---|---|---|
| **Frontend Web & 3D/AR** | **Next.js `15.5.29`** (App Router), React `19.1.1`, TypeScript `5.9`, Tailwind CSS `3.4`, Three.js `^0.180.0`, `@react-three/fiber`, `@react-three/drei`, **Framer Motion `12.23.26`**, `@floating-ui/react`, **MapLibre GL JS `^5.24.1`**, `@mediapipe/tasks-vision`, `@supabase/ssr`, `qrcode`, `lucide-react` | Landing page 3D, autentikasi Supabase, Dashboard MapLibre 3D, Butik 3D (`store3d`), Fitting Room AR & Foto (`fitting`), Checkout Snap, Analitik, Virty Widget (`VirtyGaze`), dan Spotlight Tour |
| **Backend Utama** | **Go `1.22+` standard library `net/http`**, `pgx/v5`, `golang-jwt/jwt/v5` | Verifikasi JWT Supabase (HS256 & JWKS), CRUD spasial PostGIS, tema toko, upload signed Cloudinary, analitik penjualan, Midtrans Snap + webhook SHA-512 + voucher HMAC, serta Virty AI Agent + Groq Whisper STT proxy |
| **Vision & Asset Service** | **Python `3.11+` + FastAPI**, `opencv-python-headless`, `Pillow`, `scikit-learn`, `numpy`, `pydantic` | Generator 10 template `.glb` + `virty_mascot.glb` (`services/vision/scripts/`), serta endpoint `POST /vision/extract-garment` untuk segmentasi latar, warna dominan, dan tekstur kain |
| **Database, Auth & Storage** | **Supabase** (PostgreSQL + **PostGIS**, Supabase Auth Google/Email, Supabase Storage) + opsional **Cloudinary** CDN | Tabel `profiles`, `stores` (`GEOGRAPHY(Point, 4326)`), `store_reviews`, `products`, `orders`, `order_items`, `order_vouchers`, `payment_webhook_logs`, `virty_messages`, serta bucket `store-images`, `product-photos`, `fabric-textures` |

### Identitas Visual
- **Palet Warna:**
  - `--color-primary`: **`#4169E1`** (*Royal Blue* — CTA utama, aksen aktif, logo, marker peta)
  - `--color-ice`: **`#CFEFF2`** (*Ice Mist* — tint lembut light mode, kabut pagi jendela)
  - `--color-sky`: **`#8FCDF3`** (*Sky Blue* — titik `.` logo `virtualy.`, aksen langit & maskot Virty)
  - `--color-cornflower`: **`#6FA8E8`** (*Cornflower Blue* — ring fokus & aksen kontras)
  - `--color-navy`: **`#1D3557`** (*Deep Navy* — teks light mode, permukaan kartu/langit malam)
  - `--color-white`: **`#FFFFFF`** (*Pure White* — tubuh dominan Virty & kanvas terang)
- **Tipografi (`next/font/google`):** **`Bitter`** (`--font-brand`) untuk logo & judul + **`Poppins`** (`--font-poppins`) untuk teks antarmuka.

---

## Struktur Proyek

```text
virtualy/
├── README.md                        # Dokumentasi induk proyek Virtualy
├── PRD.md                           # Dokumen kebutuhan produk (MVP final)
├── AGENTS.md                        # Blueprint teknis & standar 250 baris/file
├── virtual.md | dashboard.md | store.md | fitting.md | payment.md | virty.md | landing.md
├── HANDOFF.md                       # Catatan riwayat pengembangan awal
├── LANDING_IMPLEMENTATION_PLAN.md   # Rencana struktur naratif landing page
├── supabase/
│   ├── README.md                    # Panduan migrasi & OAuth Supabase
│   └── migrations/                  # 0001_initial.sql s.d. 0009_virty_memory_lockdown.sql
├── frontend/
│   ├── public/models/               # virty_mascot.glb & templates/01..10.glb
│   ├── public/images/virty/         # head.webp, head-gaze.webp, sapaan.webp
│   └── src/
│       ├── app/                     # Rute /, /login, /register, /dashboard, /simulation, /pesanan, /profile
│       ├── components/              # boutique/, dashboard/, landing/, tour/, virty/, auth/, ui/
│       ├── store3d/                 # Engine butik 3D, rak, POV, keranjang, desain tema
│       ├── fitting/                 # Engine AR MediaPipe & One-Euro Filter
│       ├── dashboard/               # Spatial helpers, API toko, geocode, analitik
│       ├── payment/                 # Client API checkout & voucher
│       ├── virty/                   # Client API chat, streaming SSE, VoiceRecorder, WebSpeech
│       └── utils/                   # imageColorPattern.ts (ekstraksi warna & motif lokal)
├── backend/
│   ├── cmd/server/                  # Entrypoint Go net/http server & dotenv loader
│   └── internal/
│       ├── auth/                    # Verifikasi JWT HS256 & JWKS Supabase
│       ├── dashboard/               # API spasial toko, produk, tema 3D, ulasan
│       ├── payment/                 # Midtrans Snap, webhook SHA-512, sync, voucher HMAC
│       ├── analytics/               # Laporan penjualan harian & produk terlaris
│       ├── uploads/                 # Penandatanganan upload Cloudinary
│       ├── ratelimit/               # Pembatas request webhook & API
│       └── virty/                   # Agent function calling, geocode, STT Groq, memori chat
└── services/
    └── vision/                      # FastAPI (/vision/extract-garment) & generator .glb
```

---

## Peta Rute Frontend & Endpoint API

### Rute Frontend (`frontend/src/app/`)
- `/` — Landing Page 3D & demo interaktif
- `/login`, `/register`, `/auth/callback` — Masuk/daftar akun (Google OAuth & Email via Supabase)
- `/dashboard` — Peta Spasial 3D, pencarian & filter toko, buat/ubah toko, panduan spotlight
- `/dashboard/voucher` — Panel pemilik toko untuk verifikasi & penukaran voucher QR pembeli
- `/simulation` — Simulasi Butik 3D pre-populated 10 produk contoh
- `/simulation/[storeName]` — Butik 3D milik toko tertentu (First-Person POV, keranjang, Desain Toko 3D, Tambah Produk, Kasir 3D)
- `/simulation/[storeName]/tryon` — Pemilihan mode Fitting Room
- `/simulation/[storeName]/tryon/camera` — Live AR Camera Fitting Room
- `/simulation/[storeName]/tryon/photo` — Photo Try-On (+ Foto HD opsional)
- `/api/tryon-photo` — Endpoint server-side Next.js untuk Foto HD OpenAI
- `/pesanan`, `/pesanan/[code]` — Daftar pesanan pembeli & detail struk/voucher QR
- `/profile` — Profil pengguna & analitik penjualan toko

### Endpoint Backend Go (`backend/`)
- **Umum & Auth:** `GET /health`, `GET /api/v1/me`, `POST /api/v1/uploads/sign`
- **Toko, Tema, Produk & Ulasan:**
  - `GET /api/v1/stores`, `POST /api/v1/stores`, `GET /api/v1/stores/{storeID}`, `PUT /api/v1/stores/{storeID}`, `DELETE /api/v1/stores/{storeID}`, `DELETE /api/v1/stores/{storeID}/permanent`
  - `PUT /api/v1/stores/{storeID}/theme`, `DELETE /api/v1/stores/{storeID}/theme`
  - `GET /api/v1/stores/{storeID}/products`, `POST /api/v1/stores/{storeID}/products`, `GET /api/v1/stores/{storeID}/products/{productID}`, `PUT /api/v1/stores/{storeID}/products/{productID}`, `DELETE /api/v1/stores/{storeID}/products/{productID}`
  - `GET /api/v1/stores/{storeID}/reviews`, `POST /api/v1/stores/{storeID}/reviews`
  - `GET /api/v1/stores/{storeID}/analytics`
- **Pembayaran & Voucher:**
  - `POST /api/v1/orders/checkout`, `GET /api/v1/orders`, `GET /api/v1/orders/{code}`, `POST /api/v1/orders/{code}/sync-status`
  - `POST /api/v1/payments/midtrans-webhook`
  - `GET /api/v1/stores/{storeID}/orders`, `POST /api/v1/vouchers/verify`, `POST /api/v1/vouchers/redeem`
- **Virty AI:**
  - `GET /api/v1/virty/status`, `GET /api/v1/virty/history`, `DELETE /api/v1/virty/history`
  - `POST /api/v1/virty/chat`, `POST /api/v1/virty/chat/stream`, `POST /api/v1/virty/stt`

---

## Menjalankan Proyek Secara Lokal

### Prasyarat
- Node.js `>= 20.9`
- Go `>= 1.22`
- Python `>= 3.11` (hanya jika menjalankan `services/vision` atau regenerasi `.glb`)
- Proyek Supabase dengan ekstensi **PostGIS** aktif dan migrasi `0001` s.d. `0009` terpasang (lihat [supabase/README.md](file:///Users/admin/code/virtualy/supabase/README.md)).

### 1. Konfigurasi Variabel Lingkungan
Salin template lalu isi kredensial masing-masing:
- **Backend** (`backend/.env` dari [backend/.env.example](file:///Users/admin/code/virtualy/backend/.env.example)):
  - `SUPABASE_URL`, `SUPABASE_JWT_SECRET` (opsional jika memakai JWKS), `DATABASE_URL`
  - `PORT=8080`, `FRONTEND_URL=http://localhost:3000`, `TRUST_PROXY=false`
  - `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=false`, `VOUCHER_HMAC_SECRET`
  - `AI_PROVIDER` (`openai` / `gemini`), `AI_API_KEY`, `AI_MODEL`, `GROQ_API_KEY`, `GROQ_STT_MODEL=whisper-large-v3-turbo`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (opsional; kosong = pakai Supabase Storage)
- **Frontend** (`frontend/.env.local` dari [frontend/.env.example](file:///Users/admin/code/virtualy/frontend/.env.example)):
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL=http://localhost:8080`
  - `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`, `NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION=false`
  - `NEXT_PUBLIC_MAPBOX_TOKEN` (opsional untuk geocoding alamat)
  - `OPENAI_API_KEY` (opsional, server-only untuk fitur Foto HD)

### 2. Jalankan Layanan

**Backend Go (port `8080`):**
```bash
cd backend
go run ./cmd/server
```

**Frontend Next.js (port `3000`):**
```bash
cd frontend
npm install
npm run dev
```

**Vision Service Python (opsional, port `8001`):**
```bash
cd services/vision
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

### 3. Verifikasi & Pengujian
```bash
# Frontend
cd frontend && npm run typecheck && npm run build

# Backend Go
cd backend && go test ./...

# Vision Service
cd services/vision && pytest
```

---

## Indeks Dokumentasi Proyek

| Dokumen | Fokus Bahasan |
|---|---|
| [PRD.md](file:///Users/admin/code/virtualy/PRD.md) | Visi produk, persona, alur pengguna *end-to-end*, dan batasan MVP |
| [AGENTS.md](file:///Users/admin/code/virtualy/AGENTS.md) | Blueprint desain, *color palette*, tipografi, arsitektur, dan aturan 250 baris/file |
| [landing.md](file:///Users/admin/code/virtualy/landing.md) | Spesifikasi Landing Page 3D, splash screen, transisi awan, dan demo Virty |
| [virtual.md](file:///Users/admin/code/virtualy/virtual.md) | Spesifikasi 10 template pakaian `.glb`, ruang butik, dan ekstraksi warna/motif |
| [dashboard.md](file:///Users/admin/code/virtualy/dashboard.md) | Spesifikasi Peta Spasial 3D, buat/ubah toko, popup peta, dan manajemen produk |
| [store.md](file:///Users/admin/code/virtualy/store.md) | Spesifikasi Butik 3D: First-Person POV, keranjang 3D, desain tema, Pagi/Malam, Kasir 3D |
| [fitting.md](file:///Users/admin/code/virtualy/fitting.md) | Spesifikasi Fitting Room Live AR Kamera & Photo Try-On |
| [payment.md](file:///Users/admin/code/virtualy/payment.md) | Spesifikasi Midtrans Snap, webhook SHA-512, voucher QR, dan panel penukaran |
| [virty.md](file:///Users/admin/code/virtualy/virty.md) | Spesifikasi Virty AI Function Calling, STT suara, memori, dan peluncur `VirtyGaze` |
| [supabase/README.md](file:///Users/admin/code/virtualy/supabase/README.md) | Panduan migrasi SQL (`0001`–`0009`), RLS Storage, dan setup Google OAuth |
