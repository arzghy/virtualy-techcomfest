# AGENTS.md — Master Blueprint & Panduan Eksekusi Proyek **Virtualy**

> **Dokumen Sumber Kebenaran Utama (*Single Source of Truth*):**  
> File `AGENTS.md` ini adalah panduan teknis & eksekusi induk bagi seluruh AI Coding Agent yang mengerjakan proyek **Virtualy**, bekerja berdampingan dengan **`PRD.md`** (sebagai acuan tujuan produk, target pengguna, alur pengguna, dan batasan ruang lingkup MVP v1.0). Seluruh keputusan **Brand Identity, Color Palette, Tipografi, Warna Maskot Virty, Arsitektur Tech Stack, Agent Skills, dan Urutan Eksekusi** di dokumen ini **mengikat dan menjadi standar utama** atas ke-7 file spesifikasi detail (`virtual.md`, `landing.md`, `dashboard.md`, `virty.md`, `store.md`, `payment.md`, dan `fitting.md`).

---

## 0. Prasyarat Wajib Sebelum Eksekusi (Baca `PRD.md` & Install Project Skills)

Sebelum memulai penulisan kode apa pun (**sebelum Fase 0**), AI Coding Agent **WAJIB**:
1. **Membaca `PRD.md`** untuk memahami tujuan bisnis **Virtualy**, pembagian 3 peran pengguna (*Guest*, *Pembeli*, *Pemilik Toko*), 3 alur pengguna utama, serta daftar *In-Scope / Out-of-Scope* MVP v1.0 agar tidak melakukan *over-engineering* di luar batasan produk.
2. **Menginstal dua *agent skills* wajib ke dalam proyek** dengan perintah berikut:
   ```bash
   npx skills add anthropics/skills --skill frontend-design
   npx skills add CloudAI-X/threejs-skills
   ```
   - Gunakan **`frontend-design`** saat membangun seluruh antarmuka Next.js (Landing overlay, Auth, Dashboard MapLibre, Modal Produk, Desain Toko 3D, Kasir Checkout, Voucher QR, Virty Chat) agar tampilan modern, tidak generik, dan patuh pada Design System Virtualy.
   - Gunakan **`threejs-skills`** saat membangun seluruh bagian WebGL/Three.js (10 template `.glb`, pencahayaan Pagi/Malam + Bloom, *mouse-parallax camera*, First-Person POV, Keranjang 3D, animasi teleportasi, dan AR Fitting Room overlay).

---

## 1. Identitas Brand, Visual & Design System **Virtualy**

Untuk setiap iterasi desain landing Virtualy, gunakan [Unslop](https://github.com/heydamir/unslop) dan [Taste Skill](https://github.com/Leonxlnx/taste-skill) untuk komposisi, hierarki, dan copy. Gunakan [Floating UI](https://github.com/floating-ui/floating-ui) sebagai acuan posisi dan interaksi tooltip atau popover yang menempel pada produk. Pada seluruh aplikasi dan landing, gunakan `Poppins` untuk teks antarmuka dan `Bitter` untuk logo serta judul utama Virtualy.

### A. Nama Aplikasi
- **Nama Resmi:** **Virtualy**
- **Konsep:** Platform O2O (*Online-to-Offline*) UMKM Fashion berbasis **Toko Virtual 3D Interaktif**, **Peta Spasial 3D (`MapLibre GL JS`)**, **Live AR & Photo Fitting Room**, **Pembayaran Midtrans + Voucher Tukar di Toko**, **Analitik Penjualan**, dan **Asisten AI Function Calling (Virty)**.

### B. Color Palette Resmi
*(Catatan teknis: nilai `#ID3557` dinormalisasi ke kode hex valid `#1D3557` agar valid di CSS/Tailwind/Three.js).*

| Token | Hex | Nama Warna | Penggunaan Utama (UI & 3D) |
|---|---|---|---|
| `--color-primary` | **`#4169E1`** | **Royal Blue (Warna Utama)** | Tombol CTA utama, status aktif, *highlight* navigasi, logo utama, aksen utama maskot Virty, marker utama peta |
| `--color-ice` | **`#CFEFF2`** | Ice Mist | Latar lembut (*soft tinted cards/badges*), *glassmorphism tint* di Light Mode, kabut pagi jendela butik |
| `--color-sky` | **`#8FCDF3`** | Sky Blue | Aksen sekunder, gradasi langit pagi 3D, *hover glow*, aksen sayap/syal maskot Virty |
| `--color-cornflower` | **`#6FA8E8`** | Cornflower Blue | Link interaktif, *focus ring*, aksen utama ramah-kontras di Dark Mode, garis jalur/beacon 3D |
| `--color-navy` | **`#1D3557`** | Deep Navy | Tipografi judul & teks gelap di Light Mode, permukaan *card/navbar/drawer* di Dark Mode, langit malam butik |
| `--color-white` | **`#FFFFFF`** | Pure White | **Warna dominan tubuh maskot Virty**, latar bersih Light Mode, teks di atas `#4169E1` / `#1D3557` |

- **Aturan Mode Tema:**
  - **Light Mode (Pagi Hari):** Kanvas terang (`#F8FCFD` / `#FFFFFF`), aksen lembut `#CFEFF2` & `#8FCDF3`, teks `#1D3557`, tombol utama `#4169E1`.
  - **Dark Mode (Malam Hari):** Kanvas malam (`#0D1829`), permukaan kartu `#1D3557` (transparan *glass*), teks `#F4F8FB`, aksen tombol `#4169E1` & *highlight* `#6FA8E8` / `#8FCDF3`.

### C. Tipografi (via `next/font/google`)
- **Font Utama (Headings, Display, Judul Section, Logo/Papan Nama Toko):** **`Bitter`** → CSS variable `--font-brand`.
- **Font Kedua (Body, UI Controls, Form, Tabel, Harga, Chat Virty):** **`Poppins`** (weight `400, 500, 600, 700, 800`) → CSS variable `--font-poppins`.

### D. Aturan Visual Maskot **Virty** (Override Global)
Di seluruh bagian proyek (Landing Page 3D, Floating Widget Chat, Kasir 3D):
- **Bentuk:** Burung kecil bulat yang lucu dan ekspresif (*cute stylized chubby bird*).
- **Skema Warna Wajib:**
  - **Dominan Tubuh:** **Putih bersih (`#FFFFFF`)** (kepala, dada, perut, tubuh utama).
  - **Aksen Primer:** **Royal Blue (`#4169E1`)** (ujung sayap, jambul kecil, syal/tag butik kecil di leher).
  - **Aksen Sekunder:** **Sky Blue (`#8FCDF3`)** (gradasi tepi sayap/ekor, pipi/aura cahaya lembut).
  - **Detail Wajah:** Mata bulat besar berkilau `#1D3557` dengan titik *highlight* putih, paruh mungil berwarna kuning-oranye hangat agar tetap ramah dan hidup.

---

## 2. Arsitektur Tech Stack Resmi

> **Override Aturan Stack:** Jika di dalam salah satu file `.md` detail terdapat contoh potongan kode backend berbahasa Node.js/TypeScript, **implementasikan seluruh Backend API utama menggunakan Golang**, Frontend menggunakan **Next.js**, dan pemrosesan visi/3D berat menggunakan **Python FastAPI**.

| Layer | Teknologi Resmi | Tanggung Jawab Utama |
|---|---|---|
| **Frontend Web & 3D/AR** | **Next.js `15.5.29` (App Router, TypeScript, Tailwind CSS v3.4)** + Three.js (`@react-three/fiber`, `@react-three/drei`), **Framer Motion (`12.23.26`)**, **MapLibre GL JS (`^5.24.1`)**, `@floating-ui/react`, `@mediapipe/tasks-vision`, `@supabase/ssr`, `qrcode`, `lucide-react` | Landing Page 3D, Dashboard MapLibre, Toko Virtual 3D & Desain Toko 3D (First-Person POV, Keranjang 3D, Pagi/Malam, Kasir), **Live AR Camera & Photo Fitting Room** (berjalan lokal di browser agar tanpa lag + Foto HD opsional), UI Chat & Mic Virty + Peluncur `VirtyGaze`, Spotlight Onboarding Tour, Midtrans Snap UI & Voucher QR |
| **Backend Utama (Core API)** | **Golang (`Go 1.22+`)** — standard library **`net/http`** + **`pgx/v5`** + `golang-jwt/jwt/v5` | Verifikasi JWT/JWKS **Supabase Auth** (`SUPABASE_JWT_SECRET` / JWKS), CRUD Toko Spasial (PostGIS) & Tema Desain Toko (`theme.go`), Review & Rating, CRUD Produk, Analitik Penjualan (`analytics`), Signed Upload Cloudinary (`uploads`), **Midtrans Snap Sandbox** (Checkout, SHA-512 Webhook, Sync Status, Voucher HMAC & Redeem), **Proxy Groq Whisper STT (`whisper-large-v3-turbo`)**, dan **Virty AI Function Calling Engine** (dengan RBAC ketat `owner_id`) |
| **Vision & 3D Microservice** | **Python 3.11+ & FastAPI** (`Pillow`, `opencv-python-headless`, `scikit-learn`, `numpy`, `pydantic`) | 1) Script generator 10 template `.glb` & `virty_mascot.glb`;<br>2) Endpoint `POST /vision/extract-garment` untuk segmentasi latar + ekstraksi warna dominan & *seamless pattern texture* dari foto produk UMKM (dipadukan dengan ekstraksi lokal HTML5 Canvas di browser) |
| **Database & Storage** | **Supabase (Managed PostgreSQL + PostGIS + Supabase Storage + Google & Email Auth via Supabase Auth)** + opsional **Cloudinary** | Database utama menyimpan `profiles`, `stores` (`GEOGRAPHY(Point, 4326)`, `theme jsonb`, maks. 1 toko aktif `stores_one_active_per_owner`), `store_reviews`, `products`, `orders`, `order_items`, `order_vouchers`, `payment_webhook_logs`, dan `virty_messages`; **Supabase Storage** (`store-images`, `product-photos`, `fabric-textures`) atau Cloudinary untuk aset gambar |

> **Catatan Best Practice Live AR & Photo Try-On:**  
> Jangan kirim stream video webcam frame-by-frame ke server untuk mode *live camera* (akan lag akibat latensi jaringan). Tetap jalankan **Live Camera Tracking (`@mediapipe/tasks-vision` GPU + Three.js overlay)** dan **Photo Try-On (`/tryon/photo`)** 100% di sisi browser Next.js, dengan opsi tombol **Foto HD** server-side Next.js (`/api/tryon-photo`) bila `OPENAI_API_KEY` dipasang. Manfaatkan **Python FastAPI** khusus untuk tugas ekstraksi gambar berat (`OpenCV` + `scikit-learn`) dan generator `.glb`.

---

## 3. Peta Seluruh Dokumen Proyek (`PRD.md` + 7 File Spesifikasi)

Seluruh kebutuhan proyek dibagi menjadi 1 dokumen produk utama + 7 modul teknis yang saling terintegrasi:

0. **`PRD.md`** — *Product Requirements Document*: merangkum visi produk **Virtualy**, target keberhasilan MVP, prasyarat instalasi skills, 3 persona pengguna (*Guest*, *Pembeli*, *Pemilik Toko*), 3 alur *end-to-end*, serta batasan *Out-of-Scope* & privasi/keamanan.
1. **`virtual.md`** — Fondasi aset 3D: 10 file `.glb` pakaian (UV & material slot `mat_fabric_primary`, `mat_hardware`, `mat_sole`), ruangan butik menghadap jendela panorama besar, layout 10 rak, & pipeline warna/motif foto ke 3D.
2. **`dashboard.md`** — Halaman setelah login: Peta Spasial 3D (**MapLibre GL JS**), pembuatan/ubah toko (`CreateStoreDrawer` dengan `ImageCropper`), popup info toko + rating/review + tombol *"Kunjungi Toko"*, strip langit `VirtyFlight`, manajemen produk, serta **Spotlight Onboarding Tour**.
3. **`store.md`** — Pengalaman di dalam Toko Virtual 3D (`/simulation/[storeName]`): First-Person POV (`Y=1.65m`), Keranjang Belanja 3D di tangan + animasi terbang item + tumpukan & badge jumlah, mode realistis **Pagi (Light Mode)** vs **Malam (Dark Mode, lampu menyala)**, **Desain Toko 3D** (`StoreDesigner`), **Tambah Produk** (`ProductStudio`), dan **Meja Kasir 3D**.
4. **`payment.md`** — Sistem pembayaran: **Midtrans Snap Sandbox** langsung di web, auto-update status via Webhook SHA-512 & endpoint sync, pengurangan stok idempoten, penerbitan **Digital Voucher/Receipt/Resi (QR Code + Kode Unik)** (`/pesanan`, `/pesanan/[code]`), **Verifikasi/Tukar Voucher** (`/dashboard/voucher`), dan analitik penjualan (`/profile`).
5. **`fitting.md`** — **Bilik Fitting Room 3D** di dalam toko (`/simulation/[storeName]/tryon`) + **Live AR Camera Virtual Try-On** (`/tryon/camera`: `@mediapipe/tasks-vision` + Three.js + One-Euro Filter + Mix & Match Atasan/Bawahan/Sepatu + Snapshot PNG) + **Photo Try-On** (`/tryon/photo` & `/api/tryon-photo` opsional).
6. **`virty.md`** — **Virty AI Assistant**: Input ketikan + lampiran foto + Mic (**Groq Whisper STT `whisper-large-v3-turbo`** lewat proxy Go; fallback **Web Speech API** browser), **AI Function Calling** + streaming SSE (`/api/v1/virty/chat/stream`), memori lintas perangkat (`virty_messages`), peluncur **VirtyGaze**, dan sinkronisasi real-time ke MapLibre & Toko 3D.
7. **`landing.md`** — Halaman depan **Virtualy** (`/`): Splash screen Royal Blue, Navbar kapsul kaca, Hero 3D WebGL/Three.js dengan kamera mengikuti kursor, transisi awan & burung, perkenalan maskot **Virty**, showcase bab cerita & demo, Footer ilustratif, peluncur **VirtyGaze**, serta link ke **Simulasi Toko Virtual 3D (`/simulation`)** berisi 10 jenis pakaian.

---

## 4. Flow Best Practice & Urutan Eksekusi (Step-by-Step untuk AI)

Eksekusi ke-7 file `.md` secara berurutan dari fondasi bawah ke atas (*dependency-first*) agar tidak ada kode yang harus ditulis ulang:

```text
[Prasyarat: PRD.md] ───► Install Skills (frontend-design + threejs-skills) & Cek Scope/Non-Goals MVP
                                  │
                                  ▼
[Fase 0: Monorepo, Design System Virtualy, Supabase (PostGIS + Storage) & Auth (Go + Next.js)]
                                  │
                                  ▼
[Fase 1: virtual.md] ──► Generate 10 .glb + virty_mascot.glb + FastAPI Extract Garment + Ruang Butik 3D
                                  │
                                  ▼
[Fase 2: dashboard.md] ─► Go Spatial API (PostGIS) + Next.js MapLibre Dashboard + Buat Toko & CRUD Produk
                                  │
                                  ▼
[Fase 3: store.md] ─────► First-Person POV + Keranjang 3D Interaktif + Mode Pagi/Malam + Meja Kasir 3D
                                  │
                    ┌─────────────┴─────────────┐
                    ▼                           ▼
         [Fase 4: payment.md]         [Fase 5: fitting.md]
     Midtrans Sandbox, Webhook,     Bilik Fitting Room 3D &
     Voucher QR & Panel Redeem      Live AR Try-On (MediaPipe)
                    └─────────────┬─────────────┘
                                  ▼
[Fase 6: virty.md] ─────► Go Proxy Groq Whisper STT + AI Function Calling (RBAC) + Floating Virty Widget
                                  │
                                  ▼
[Fase 7: landing.md] ───► Landing Page 3D + Mouse Parallax + Virty Intro + Teleport ke Simulasi Toko 3D
                                  │
                                  ▼
[Fase 8: E2E Verification] ► Uji Alur Lengkap User & Pemilik Toko + Build Check (Next.js, Go, FastAPI)
```

### Rincian Tugas per Fase

#### Fase 0 — Inisialisasi Monorepo, Design System Virtualy, Database & Auth
1. Buat struktur direktori monorepo yang rapi:
   ```text
   virtualy/
   ├── README.md                     # Dokumentasi induk & panduan menjalankan proyek
   ├── PRD.md                        # Product Requirements, User Flows & Scope/Non-Goals MVP
   ├── AGENTS.md                     # Master Blueprint, Design System, Tech Stack & Aturan Kode
   ├── virtual.md | landing.md | dashboard.md | virty.md | store.md | payment.md | fitting.md
   ├── supabase/
   │   ├── README.md                 # Panduan migrasi & OAuth Supabase
   │   └── migrations/               # SQL Migrations 0001_initial s.d. 0009_virty_memory_lockdown
   ├── frontend/                     # Next.js 15 (App Router + TS + Tailwind + Three.js + MapLibre + MediaPipe)
   │   ├── public/models/
   │   │   ├── virty_mascot.glb
   │   │   └── templates/            # 01_kaos_lengan_pendek.glb ... 10_jaket.glb
   │   └── src/
   │       ├── app/                  # Routes: /, /login, /register, /dashboard, /dashboard/voucher, /simulation/[storeName](/tryon/camera|photo), /pesanan, /profile
   │       ├── components/           # boutique/, dashboard/, landing/, tour/, virty/ (VirtyWidget & VirtyGaze), auth/, ui/
   │       ├── store3d/              # BoutiqueEngine, DisplayRacks, store-theme, storage, catalog
   │       ├── fitting/              # TryOnEngine, pose/mesh fitting utilities
   │       └── virty/                # virty-api, VoiceRecorder, WebSpeech
   ├── backend/                      # Golang Core API (net/http + pgx/v5)
   │   ├── cmd/server/main.go
   │   └── internal/
   │       ├── auth/                 # Verifikasi JWT/JWKS Supabase Auth
   │       ├── dashboard/            # CRUD Toko Spasial (PostGIS), Tema 3D, Produk & Ulasan
   │       ├── payment/              # Midtrans Snap Sandbox, Webhook SHA-512, Sync, Voucher HMAC & Redeem
   │       ├── analytics/            # Laporan penjualan harian & produk terlaris toko
   │       ├── uploads/              # Signed upload Cloudinary
   │       ├── ratelimit/            # Rate limiter API & webhook
   │       └── virty/                # Agent Function Calling, Geocode, STT Groq Whisper & Memori Chat
   └── services/
       └── vision/                   # Python FastAPI Microservice
           ├── main.py               # POST /vision/extract-garment
           └── scripts/
               └── generate_glb_templates.py  # Generator 10 pakaian .glb + virty_mascot.glb
   ```
2. Konfigurasikan Tailwind CSS & `layout.tsx` Next.js dengan palette `#CFEFF2`, `#8FCDF3`, `#6FA8E8`, **`#4169E1`**, `#1D3557`, font **`Bitter`** (`--font-brand`) + **`Poppins`** (`--font-poppins`), serta *ThemeProvider* (`light` / `dark`) yang juga dibaca oleh scene 3D.
3. Konfigurasikan **Supabase (Database, Storage & Google Auth)**:
   - Aktifkan ekstensi **PostGIS** di Supabase (`CREATE EXTENSION IF NOT EXISTS postgis;` atau lewat *Supabase Dashboard → Database → Extensions*).
   - Buat bucket **Supabase Storage** (`store-images`, `product-photos`, `fabric-textures`).
   - Jalankan migrasi SQL lengkap di `supabase/migrations/` (gabungan skema `dashboard.md`, `store.md`, `payment.md`, plus trigger/sync `auth.users` → tabel `users`/`profiles` agar `id`, `email`, `full_name`, dan `avatar_url` dari akun Google otomatis tersimpan).
   - Aktifkan **Google OAuth Provider** di *Supabase Dashboard → Authentication → Providers → Google* (tambahkan Redirect URL `${FRONTEND_URL}/auth/callback`).
   - Di **Frontend Next.js**: gunakan `@supabase/ssr` / `@supabase/supabase-js` dengan tombol **"Masuk dengan Google"** (`supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "${FRONTEND_URL}/auth/callback" } })`), tangani `/auth/callback`, lalu kirim `Authorization: Bearer <access_token>` ke Backend Golang.
   - Di **Backend Golang**: buat middleware verifikasi JWT Supabase (`SUPABASE_JWT_SECRET` atau JWKS `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`) untuk mengamankan seluruh endpoint terproteksi & menegakkan RBAC `owner_id`.

#### Fase 1 — Eksekusi `virtual.md` (Aset `.glb` & Mesin Toko 3D)
1. Buat dan jalankan `services/vision/scripts/generate_glb_templates.py` untuk menghasilkan **10 file `.glb` pakaian** di `frontend/public/models/templates/` + **`virty_mascot.glb`** (putih dominan, aksen `#4169E1` & `#8FCDF3`). Pastikan setiap pakaian punya UV rapi dan slot `mat_fabric_primary`, `mat_hardware`, `mat_sole`.
2. Bangun endpoint FastAPI `POST /vision/extract-garment` (`OpenCV` + `Pillow` + `scikit-learn` warna dominan/sekunder + *center fabric pattern tile*) sekaligus ekstraksi HTML5 Canvas di frontend (`utils/imageColorPattern.ts`).
3. Bangun komponen dasar Toko Virtual 3D: ruangan butik modern berpalet hangat-biru lembut Virtualy menghadap **jendela kaca panorama besar dengan pemandangan indah**, serta **10 unit rak/podium display** dengan slot koordinat dinamis.

#### Fase 2 — Eksekusi `dashboard.md` (Peta Spasial MapLibre & Manajemen Toko/Produk)
1. Implementasikan API Go untuk `stores` (`/api/v1/stores`, konversi `lng, lat` → PostGIS `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography`, query radius `ST_DWithin`, batas 1 toko aktif/akun), `store_reviews` (auto-recompute `rating_avg` & `rating_count`), dan `products` (foto wajib + ekstraksi 3D otomatis tanpa input warna manual).
2. Bangun halaman `/dashboard` di Next.js dengan Peta **MapLibre GL JS** 3D utama, drawer **"Buat / Ubah Profil Toko"** (`ImageCropper` 16:9), **Popup Toko** (gambar, lokasi spasial, nama, rating, review, tombol **"Kunjungi Toko"**), filter **Terdekat** / **Kab/Kota** / *segmented filter* **Rating**, strip langit `VirtyFlight`, dan **Spotlight Onboarding Tour**.

#### Fase 3 — Eksekusi `store.md` (POV Orang Pertama, Keranjang 3D, Desain Toko, Pagi/Malam & Kasir)
1. Bangun route `/simulation/[storeName]` yang memuat produk dan tema milik toko tersebut (atau toko simulasi bawaan di `/simulation`).
2. Aktifkan **First-Person POV** (+ pathfinding A\* & collision), **Keranjang Belanja 3D di tangan**, tumpukan 3D & badge jumlah, sistem pencahayaan realistis **Light Mode (Pagi)** vs **Dark Mode (Malam dengan lampu toko, LED strip, bloom, bintang)**, panel **Desain Toko 3D** (`StoreDesigner`), panel **Tambah Produk** (`ProductStudio`), dan **Meja Kasir 3D** dengan Virty kasir.

#### Fase 4 — Eksekusi `payment.md` (Midtrans Sandbox & Voucher/Resi Penukaran)
1. Implementasikan di Golang: `POST /api/v1/orders/checkout` (validasi stok & hitung harga server-side → Midtrans Snap Sandbox), `POST /api/v1/payments/midtrans-webhook` (verifikasi SHA-512 + transaksi DB idempoten: set `paid` → kurangi stok → buat `order_vouchers` dengan kode unik & QR HMAC), `POST /api/v1/orders/{code}/sync-status`, endpoint verifikasi & tukar voucher (`POST /api/v1/vouchers/verify` & `/redeem`), serta analitik penjualan (`GET /api/v1/stores/{storeID}/analytics`).
2. Hubungkan popup **Midtrans Snap** di Meja Kasir 3D (`CashierCheckout`), tampilan otomatis **Digital Voucher/Receipt/Resi** (QR Code + kode unik + cetak/unduh + rute lokasi toko), halaman `/pesanan` & `/pesanan/[code]` pembeli, halaman **`/dashboard/voucher`** untuk pemilik toko, dan halaman `/profile` untuk analitik penjualan.

#### Fase 5 — Eksekusi `fitting.md` (Fitting Room 3D & Live AR / Photo Try-On)
1. Pasang **Bilik Fitting Room 3D** (berseberangan dengan Meja Kasir 3D) dengan cermin LED yang menyala saat Dark Mode, mengarah ke `/simulation/[storeName]/tryon`.
2. Implementasikan **Live AR Camera Try-On** (`/tryon/camera`) 100% gratis di browser Next.js menggunakan `@mediapipe/tasks-vision` (`PoseLandmarker` GPU) + Three.js overlay (menyembunyikan hanger `.glb`) + **One-Euro Filter** + **Mix & Match** (Atasan + Bawahan + Sepatu) + Snapshot PNG + tombol *"Masukkan ke Keranjang"*.
3. Tambahkan **Mode Upload Foto Try-On** (`/tryon/photo`) lengkap dengan opsi server-side **Foto HD** (`/api/tryon-photo` bila `OPENAI_API_KEY` dipasang) jika user tidak memakai webcam.

#### Fase 6 — Eksekusi `virty.md` (Virty AI Function Calling + Groq Whisper STT)
1. Implementasikan di Golang:
   - `POST /api/v1/virty/stt`: proxy aman menuju **Groq Speech-to-Text (`whisper-large-v3-turbo`)** dengan prompt berisi istilah fashion Virtualy; frontend memakai **Web Speech API** sebagai fallback bila `GROQ_API_KEY` kosong.
   - `POST /api/v1/virty/chat` & `POST /api/v1/virty/chat/stream`: loop *AI Function Calling* dengan memori lintas perangkat (`virty_messages`), memisahkan ketat **Read/Navigation Tools** dan **Write Tools** (`store.owner_id === user.id`).
2. Bangun **Floating Virty Widget** dengan peluncur **`VirtyGaze`** (mata mengikuti kursor di dekatnya + pil *"Tanya Virty"*) di Dashboard, Toko 3D, Ruang Coba, Pesanan, Voucher, dan Profil, lengkap dengan input ketikan, mic waveform, lampiran foto produk, panduan Spotlight internal panel, dan sinkronisasi aksi real-time (`virty:action`) ke MapLibre & scene 3D.

#### Fase 7 — Eksekusi `landing.md` (Landing Page 3D & Simulasi Toko)
1. Bangun halaman `/` di Next.js dengan **Splash Screen Royal Blue**, **Navbar kapsul kaca** (`virtualy.`, audio, matahari/bulan, Masuk), **Hero 3D** dengan *mouse-parallax camera*, transisi **awan & kawanan burung** berbasis scroll (**Framer Motion**), bab cerita & demo interaktif (Alur, Etalase, Fitting 3D, Pickup Pass, Virty), **Footer ilustratif** dengan Virty di atap, peluncur **VirtyGaze**, serta navigasi menuju **Simulasi Toko Virtual 3D (`/simulation`)** berisi 10 contoh pakaian 3D.

#### Fase 8 — Pengujian Alur End-to-End (*Full User Journey*)
Verifikasi alur berikut berjalan mulus tanpa error di console maupun backend:
1. Buka `/` (**Landing Page Virtualy**) → Splash Screen → gerakkan kursor di Hero 3D → scroll melewati awan, burung, dan semua bab → masuk `/simulation` (10 jenis pakaian sudah terpajang).
2. Login via **Google / Email Auth (Supabase)** → otomatis masuk `/dashboard` (**Peta MapLibre 3D**) → ikuti Spotlight Tour → **Buat Toko** (lokasi PostGIS Point & pin otomatis muncul) → klik pin → klik **"Kunjungi Toko"** → masuk Toko 3D (`/simulation/[storeName]`).
3. Tambah produk (lewat Studio + foto + ukuran, atau via chat/suara/foto ke **Virty AI**) → warna & motif otomatis diterapkan ke template `.glb` → tampil di rak Toko 3D; sesuaikan tema di **Desain Toko 3D**.
4. Uji **Light Mode (Pagi)** & **Dark Mode (Malam)**, coba pakaian di **Fitting Room (`/tryon/camera` atau `/tryon/photo`)**, masukkan item ke **Keranjang 3D**, jalan ke **Meja Kasir 3D**, bayar lewat **Midtrans Sandbox** → status otomatis `paid` → lihat **Voucher/Resi QR** di `/pesanan/[code]` → verifikasi & tukar voucher di `/dashboard/voucher` serta cek omzet di `/profile`.

---

## 5. Daftar Variabel Lingkungan Terpadu (`.env.example`)

```env
# --- Database & Storage (Supabase PostgreSQL + PostGIS) ---
DATABASE_URL=postgresql://postgres.[project-ref]:[password]@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true
DIRECT_URL=postgresql://postgres.[project-ref]:[password]@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
SUPABASE_URL=https://[project-ref].supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key   # HANYA di Backend Golang!
SUPABASE_JWT_SECRET=your_supabase_jwt_secret               # HANYA di Backend Golang!

# --- Backend Golang ---
PORT=8080
VOUCHER_HMAC_SECRET=change_this_to_a_strong_random_secret  # Untuk tanda tangan QR Voucher
VISION_SERVICE_URL=http://localhost:8001
FRONTEND_URL=http://localhost:3000

# --- Midtrans (Sandbox Default) ---
MIDTRANS_IS_PRODUCTION=false
MIDTRANS_MERCHANT_ID=Gxxxxxxxxx
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxxxxxxxxxx

# --- Virty AI & STT (Backend Only) ---
# STT utama: Groq Whisper (free tier). Bila kosong, frontend memakai Web Speech API browser.
GROQ_API_KEY=your_groq_api_key
GROQ_STT_MODEL=whisper-large-v3-turbo
AI_PROVIDER=openai
AI_API_KEY=your_openai_api_key
AI_MODEL=gpt-4.1-mini

# --- Cloudinary (Backend Only; kosong = fallback Supabase Storage) ---
# Upload gambar ditandatangani backend (signed upload); API secret tidak ke browser.
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

# --- Frontend Next.js ---
NEXT_PUBLIC_API_URL=http://localhost:8080
NEXT_PUBLIC_SUPABASE_URL=https://[project-ref].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
NEXT_PUBLIC_MAPBOX_TOKEN=your_optional_mapbox_geocoding_token
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxxxx
NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION=false
OPENAI_API_KEY=                                          # Opsional server-only Next.js untuk Foto HD (/api/tryon-photo)
```

---

## 6. Aturan Kualitas, Batasan Produk (`PRD.md`) & Guardrails untuk AI Agent

1. **Patuh pada Scope & Non-Goals MVP v1.0 (`PRD.md`):**
   - Fokus pada **10 template `.glb` baku** (tidak perlu membangun fitur upload `.glb` kustom bebas oleh user atau *real-time cloth physics* berat).
   - Fokus pada alur **O2O Pickup Voucher** yang ditukar di toko fisik (tidak perlu integrasi API kurir logistik/ongkir pihak ketiga pada v1.0).
   - Default UX difokuskan pada **1 toko utama per pemilik toko** (agar alur Dashboard & perintah suara Virty ringkas), sambil menjaga skema DB tetap siap diperluas ke multi-toko.
2. **Jangan Bocorkan Secret:** `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`, `VOUCHER_HMAC_SECRET`, `MIDTRANS_SERVER_KEY`, `GROQ_API_KEY`, `AI_API_KEY`, `CLOUDINARY_API_SECRET` (di backend Go), dan `OPENAI_API_KEY` (di server Next.js `/api/tryon-photo`) **dilarang keras** terekspos ke bundle client browser.
3. **Jangan Percaya Input Harga/Kepemilikan dari Frontend:** Perhitungan total checkout, validasi stok, verifikasi **SHA-512 Midtrans Webhook**, dan validasi **RBAC `store.owner_id === currentUser.id`** (termasuk saat dipanggil lewat Virty AI Function Calling) **wajib ditegakkan di backend Golang**.
4. **Konsistensi Visual Virtualy:** Semua halaman UI, kartu, tombol, modal, dan aksen 3D wajib memakai palette `#CFEFF2`, `#8FCDF3`, `#6FA8E8`, `#4169E1` (primary), `#1D3557`, tipografi `Bitter` + `Poppins`, serta maskot Virty dominan **Putih** dengan aksen `#4169E1` & `#8FCDF3`.
5. **Privasi Kamera & Graceful Fallback:** Video webcam Fitting Room diproses **100% lokal di browser** (hentikan `MediaStream` via `track.stop()` segera saat keluar Fitting Room), serta sediakan *graceful fallback* informatif apabila token pihak ketiga (`NEXT_PUBLIC_MAPBOX_TOKEN`, `GROQ_API_KEY`, `MIDTRANS_SERVER_KEY`) belum diisi saat pengujian lokal.
6. **Performa WebGL & Memori:** Selalu *dispose* resource Three.js yang tidak terpakai saat berpindah route, jeda *render loop* toko utama saat kamera AR aktif penuh, dan pastikan semua 10 file `.glb` ringan (`< 500 KB` per file).

---

## 7. Standar Keterbacaan Kode & Batas Maksimal 250 Baris (Ramah Non-Developer)

Agar seluruh kode proyek **Virtualy** tetap mudah dibaca dan ditinjau oleh siapa saja (developer, desainer, tim produk, maupun juri hackathon) tanpa harus menggulir ratusan baris dalam satu file:

1. **Batas Keras Maksimal `250` Baris per File Sumber:**
   - Setiap file kode sumber yang ditulis atau diedit (`.ts`, `.tsx`, `.css`, `.go`, `.py`) **wajib maksimal `250` baris** (termasuk komentar dan spasi baris).
   - *Pengecualian:* file otomatis/lockfile (`package-lock.json`, `go.sum`, `next-env.d.ts`), data vektor/aset statis (`.json`, `.glb`), dan migrasi SQL historis di `supabase/migrations/`.
2. **Dilarang Mengakali Batas Baris (*Anti-Minification Rule*):**
   - Dilarang keras memadatkan beberapa statement atau aturan CSS ke dalam satu baris panjang, maupun menghapus baris kosong pemisah logis demi mengecilkan angka `wc -l`. Tujuan aturan ini adalah keterbacaan manusia, bukan sekadar mengejar angka baris.
3. **Pemecahan Modul Berbasis Tanggung Jawab Tunggal (*Single Responsibility*):**
   - Satu file hanya menangani satu bagian layar atau satu peran logis yang jelas (contoh: pisahkan `LandingHeader.tsx`, `AudienceBuyerCard.tsx`, `AudienceOwnerCard.tsx`, `PickupPassCard.tsx`, `VirtyConversationCard.tsx`).
   - Untuk CSS fitur yang melebihi `250` baris, pecah per domain visual (misalnya `landing-hero.css`, `landing-motion.css`, `landing-teleport.css`) lalu impor di file CSS utama fitur tersebut.
4. **Penamaan & Komentar Pengantar Ramah Non-Developer:**
   - Gunakan nama file, komponen, dan fungsi yang langsung menjelaskan fitur produk (hindari singkatan kabur seperti `CompA`, `Helper2`, atau `Misc`).
   - Tambahkan komentar pengantar singkat 1–2 baris di puncak setiap komponen/modul dalam bahasa sederhana yang menjelaskan bagian layar atau fungsi bisnis apa yang ditangani file tersebut.
5. **Aturan *Touch-and-Split* pada File Lama:**
   - Setiap kali menyentuh/mengedit file lama yang sudah melebihi `250` baris, pecah bagian terkait ke sub-modul yang rapi hingga file yang diedit turun menjadi `<= 250` baris, lalu verifikasi dengan `wc -l` sebelum selesai.
