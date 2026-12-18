<div align="center">

<img src="docs/brand/virtualy-banner.png" alt="Virtualy, butik virtual 3D untuk UMKM fesyen Indonesia" width="100%">

<h3>Temukan toko fesyen lokal di peta, jelajahi butiknya dalam 3D, coba bajunya, lalu ambil langsung di toko.</h3>

<p>
  <a href="https://virtualy-topaz.vercel.app"><img src="https://img.shields.io/badge/Demo_Live-virtualy--topaz.vercel.app-4169E1?style=for-the-badge&logo=vercel&logoColor=white" alt="Demo live"></a>
  <a href="https://backend-production-c3c8cd89.up.railway.app/health"><img src="https://img.shields.io/badge/API-Railway-1D3557?style=for-the-badge&logo=railway&logoColor=white" alt="Status API"></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js_15-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js">
  <img src="https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Three.js-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/Go_1.22-00ADD8?style=flat-square&logo=go&logoColor=white" alt="Go">
  <img src="https://img.shields.io/badge/Supabase_+_PostGIS-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/Midtrans-002855?style=flat-square" alt="Midtrans">
</p>

<p>
  <a href="#latar-belakang">Latar belakang</a> ·
  <a href="#coba-demo">Coba demo</a> ·
  <a href="#fitur-utama">Fitur</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#arsitektur">Arsitektur</a> ·
  <a href="#menjalankan-secara-lokal">Menjalankan lokal</a> ·
  <a href="#dokumentasi">Dokumentasi</a>
</p>

</div>

---

## Latar belakang

> **Techcomfest 2027, Web Application Competition**
> Sub-Tema 2: **Economy & Digital Empowerment (UMKM/Ekonomi Kreatif)**, *Driving Local Economic Growth through Web Innovation*.
> Fokus: digitalisasi UMKM untuk memperluas akses pasar, meningkatkan efisiensi operasional, dan mendorong pertumbuhan ekonomi lokal yang inklusif (SDG 8).

UMKM fesyen Indonesia punya produk yang bagus, tetapi sulit ditemukan pembeli di luar lingkungan sekitarnya. Foto katalog biasa tidak menunjukkan suasana toko, pembeli ragu soal ukuran dan warna, dan banyak toko kecil belum punya kanal penjualan daring yang rapi.

**Virtualy** adalah platform *Online-to-Offline* (O2O) yang menjembatani hal itu:

1. **Temukan**: toko UMKM tampil sebagai pin di peta spasial 3D, lengkap dengan alamat, rating, dan ulasan.
2. **Jelajahi**: setiap toko punya butik virtual 3D yang bisa dimasuki dari sudut pandang orang pertama.
3. **Coba**: pakaian dicoba lewat kamera AR langsung di browser atau lewat unggah foto.
4. **Bayar & ambil**: pembayaran lewat Midtrans, lalu pembeli menerima voucher QR untuk mengambil barang di toko fisik.

### Relevansi dengan SDG 8: Pekerjaan Layak dan Pertumbuhan Ekonomi

| Target SDG 8 | Kontribusi Virtualy |
|---|---|
| **8.2** Produktivitas lewat inovasi dan peningkatan teknologi | Pemilik toko cukup memotret produk; warna dan motif kain diekstrak otomatis ke model 3D tanpa perlu keahlian desain 3D. |
| **8.3** Mendorong pertumbuhan usaha mikro, kecil, dan menengah | Toko kecil mendapat etalase digital, pembayaran daring, dan analitik penjualan tanpa biaya membangun aplikasi sendiri. |
| **8.3** Akses ke layanan keuangan | Pembayaran QRIS, virtual account, dan e-wallet lewat Midtrans; status lunas diperbarui otomatis tanpa unggah bukti transfer. |

Alur ambil-di-toko menjaga pembeli tetap datang ke toko fisik, sehingga penjualan daring ikut menghidupkan toko offline.

---

## Coba demo

Buka **https://virtualy-topaz.vercel.app**. Peta, butik 3D, dan coba baju bisa dipakai tanpa akun. Untuk membayar, masuk dulu lewat Google atau daftar dengan email; keranjang tetap tersimpan setelah masuk.

**Toko contoh:** *Atelier Loka* (Jalan Braga, Bandung) untuk kemeja, kaus, dan jaket, serta *Jos Gandos* (Bogor) untuk sepatu.

### Alur belanja

1. Dari peta, pilih toko lalu masuk ke butik 3D. Jalan dengan `W A S D`, klik produk di rak untuk melihat detail dan memilih ukuran.
2. Coba baju lewat **Ruang coba** (kamera AR atau unggah foto), lalu masukkan ke keranjang. Virty juga bisa diminta, misalnya *"Masukkan Kaos Katun Sand ukuran L dari Atelier Loka ke keranjang"*.
3. Buka keranjang, pilih **Arahkan ke kasir**, lalu **Checkout di kasir**. Isi nama penerima dan nomor WhatsApp, lalu tekan **Bayar sekarang**.

### Membayar di mode sandbox

Pembayaran memakai **Midtrans Sandbox**: popup Midtrans bertanda **TEST** dan tidak ada uang sungguhan yang berpindah. Karena tidak ada bank atau e-wallet asli, "pembayaran" dilakukan di **simulator Midtrans**:

| Metode di popup | Cara membayar |
|---|---|
| **Virtual account** (BCA, BNI, BRI, dan lainnya) | Salin nomor VA dari popup. Buka [simulator.sandbox.midtrans.com](https://simulator.sandbox.midtrans.com/), pilih bank yang sama di menu, tempel nomor VA, tekan **Inquire**, lalu **Pay**. |
| **QRIS / GoPay** | Klik kanan gambar QR di popup, pilih *Copy image address*. Buka menu **QRIS** di simulator, tempel ke kolom *QR Code Image Url*, lalu bayar. |

Setelah simulator menampilkan *Simulated payment is successful*, kembali ke tab Virtualy. Status pesanan berubah menjadi **Lunas** dalam beberapa detik dan **voucher QR** muncul. Voucher juga bisa dibuka lagi lewat menu akun (avatar di kanan atas), pilih **Pesanan & voucher**.

### Menukar voucher (sisi pemilik toko)

Pemilik toko membuka menu akun, pilih **Tukar voucher**, lalu memindai QR atau mengetik kode voucher (`VRT-XXXX-XXXX`). Voucher hanya berlaku di toko tujuan dan hanya bisa ditukar sekali. Pemilik toko tidak dapat membeli dari tokonya sendiri.

---

## Fitur utama

| | |
|---|---|
| ![Landing page 3D](docs/screenshots/01-landing-hero.jpg) | ![Peta toko spasial 3D](docs/screenshots/06-dashboard-map.jpg) |
| **Landing page 3D**: hero butik WebGL dengan kamera yang mengikuti kursor, transisi awan, dan maskot Virty. | **Peta toko spasial**: pin toko UMKM di MapLibre 3D dengan filter kab/kota, terdekat, dan rating. |
| ![Butik virtual 3D](docs/screenshots/07-butik-3d.png) | ![Asisten Virty](docs/screenshots/03-landing-virty.jpg) |
| **Butik virtual 3D**: jalan dengan WASD atau joystick, bawa keranjang 3D, mode pagi dan malam. | **Asisten Virty**: chat teks atau suara untuk mencari toko, produk, dan mengelola produk toko. |
| ![Pesan online, ambil di toko](docs/screenshots/02-landing-pickup.jpg) | ![Footer ilustratif](docs/screenshots/05-landing-footer.jpg) |
| **Pesan online, ambil di toko**: pembayaran Midtrans dan voucher QR sekali pakai. | **Identitas visual**: palet royal blue, huruf Bitter dan Poppins, maskot Virty. |

### Untuk pembeli
- **Peta toko 3D**: cari toko berdasarkan nama, alamat, kab/kota, lokasi terdekat, atau rating.
- **Butik 3D**: 10 jenis pakaian 3D (kaos, kemeja, jaket, celana, rok, sepatu) dengan warna dan motif sesuai foto produk.
- **Ruang coba**: mode **kamera AR** (pelacakan pose MediaPipe, 100% di browser, video tidak dikirim ke server) dan mode **foto** untuk memadupadankan atasan, bawahan, dan sepatu.
- **Kasir 3D**: checkout Midtrans Snap, lalu voucher QR terbit otomatis di halaman pesanan.
- **Rating & ulasan** toko setelah transaksi.

### Untuk pemilik toko (UMKM)
- **Buka toko**: pasang pin lokasi lewat pencarian alamat, unggah foto fasad.
- **Tambah produk dari foto**: foto dipotong, lalu warna dominan dan motif kain diterapkan otomatis ke model 3D.
- **Desain toko 3D**: atur papan nama, logo, warna dinding, lantai, rak, lampu, dan pemandangan jendela.
- **Tukar voucher**: verifikasi kode atau QR pembeli; voucher hanya bisa ditukar sekali dan hanya di toko tujuan.
- **Analitik penjualan**: omzet harian dan produk terlaris untuk 7, 30, atau 90 hari.

### Di semua halaman
- **Virty**: asisten dengan input teks, suara (Groq Whisper), dan lampiran foto; bisa memfilter peta, mengarahkan ke rak atau kasir, dan mengelola produk milik sendiri.
- **Panduan interaktif**: tur langkah demi langkah di peta, butik, ruang coba, pesanan, voucher, dan profil.

---

## Tech stack

| Lapisan | Teknologi |
|---|---|
| **Frontend** | ![Next.js](https://img.shields.io/badge/Next.js_15.5-000?logo=nextdotjs&logoColor=fff) ![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript_5.9-3178C6?logo=typescript&logoColor=fff) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_3.4-06B6D4?logo=tailwindcss&logoColor=fff) ![Framer Motion](https://img.shields.io/badge/Framer_Motion-0055FF?logo=framer&logoColor=fff) |
| **3D, peta & AR** | ![Three.js](https://img.shields.io/badge/Three.js_0.180-000?logo=threedotjs&logoColor=fff) ![React Three Fiber](https://img.shields.io/badge/React_Three_Fiber-000?logo=react&logoColor=fff) ![MapLibre](https://img.shields.io/badge/MapLibre_GL_5-396CB2?logo=maplibre&logoColor=fff) ![MediaPipe](https://img.shields.io/badge/MediaPipe_Pose-0097A7?logo=google&logoColor=fff) |
| **Backend** | ![Go](https://img.shields.io/badge/Go_1.22-00ADD8?logo=go&logoColor=fff) `net/http` · `pgx/v5` · `golang-jwt/v5` |
| **Database & auth** | ![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=fff) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL_+_PostGIS-4169E1?logo=postgresql&logoColor=fff) Google OAuth & email, Storage |
| **Pembayaran** | ![Midtrans](https://img.shields.io/badge/Midtrans_Snap-002855) webhook SHA-512, voucher QR bertanda tangan HMAC |
| **AI & suara** | ![OpenAI](https://img.shields.io/badge/OpenAI-412991?logo=openai&logoColor=fff) function calling Virty & foto try-on · ![Groq](https://img.shields.io/badge/Groq_Whisper-F55036) speech-to-text |
| **Aset & visi** | ![Python](https://img.shields.io/badge/Python_3.11-3776AB?logo=python&logoColor=fff) ![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=fff) ![OpenCV](https://img.shields.io/badge/OpenCV-5C3EE8?logo=opencv&logoColor=fff) generator 10 template `.glb` · ![Cloudinary](https://img.shields.io/badge/Cloudinary-3448C5?logo=cloudinary&logoColor=fff) |
| **Hosting** | ![Vercel](https://img.shields.io/badge/Vercel-000?logo=vercel&logoColor=fff) frontend · ![Railway](https://img.shields.io/badge/Railway-0B0D0E?logo=railway&logoColor=fff) backend (Singapura) · Supabase (Tokyo) |

---

## Arsitektur

```mermaid
flowchart LR
  User["Pengguna<br/>browser desktop & mobile"]
  Frontend["Next.js 15 · Vercel<br/>Three.js · MapLibre · MediaPipe AR"]
  NextAPI["Next.js route<br/>/api/tryon-photo"]
  GoAPI["Go API · Railway<br/>net/http · pgx · JWT"]
  DB["Supabase<br/>PostgreSQL + PostGIS · Auth · Storage"]
  CDN["Cloudinary<br/>signed upload"]
  Midtrans["Midtrans Snap<br/>pembayaran + webhook"]
  AI["OpenAI · Groq Whisper"]

  User --> Frontend
  Frontend -->|"HTTPS + JWT"| GoAPI
  Frontend --> NextAPI
  NextAPI --> AI
  GoAPI -->|"SQL spasial & transaksi"| DB
  GoAPI --> CDN
  GoAPI -->|"snap token & cek status"| Midtrans
  Midtrans -->|"webhook SHA-512"| GoAPI
  GoAPI -->|"function calling & STT"| AI
```

### Alur pembayaran dan penukaran voucher

```mermaid
sequenceDiagram
  actor Pembeli
  participant Web as Kasir 3D (Next.js)
  participant Go as Go API
  participant Midtrans as Midtrans Snap
  actor Toko as Pemilik toko

  Pembeli->>Web: Bayar sekarang (nama & WhatsApp)
  Web->>Go: POST /api/v1/orders/checkout
  Go->>Go: Validasi stok, hitung total di server
  Go->>Midtrans: Buat transaksi Snap
  Midtrans-->>Web: Popup pembayaran
  Pembeli->>Midtrans: Bayar (QRIS / VA / e-wallet)
  Midtrans->>Go: Webhook SHA-512
  Go->>Go: Status lunas, stok berkurang, voucher QR terbit
  Pembeli->>Toko: Tunjukkan voucher QR
  Toko->>Go: POST /api/v1/vouchers/verify & redeem
  Go-->>Toko: Voucher ditukar (sekali pakai)
```

### Keamanan
- Harga, stok, dan kepemilikan toko selalu divalidasi di backend Go, bukan dipercaya dari browser.
- Webhook Midtrans diverifikasi dengan tanda tangan SHA-512; voucher ditandatangani HMAC dan hanya bisa ditukar sekali oleh toko tujuan.
- Pemilik toko tidak dapat membeli dari tokonya sendiri.
- Video kamera AR diproses di browser dan tidak pernah dikirim ke server.
- Rate limit untuk API, webhook, dan foto try-on.

---

## Struktur proyek

```text
virtualy-techcomfest/
├── frontend/                 # Next.js 15 (App Router)
│   ├── public/models/        # virty_mascot.glb & 10 template pakaian .glb
│   └── src/
│       ├── app/              # /, /login, /dashboard, /simulation, /pesanan, /profile
│       ├── components/       # landing, dashboard, boutique, tour, virty, auth, ui
│       ├── store3d/          # engine butik 3D, rak, POV, keranjang, desain toko
│       ├── fitting/          # engine AR MediaPipe & One-Euro Filter
│       ├── payment/          # klien checkout, pesanan & voucher
│       └── virty/            # klien chat, streaming SSE, perekam suara
├── backend/                  # Go API
│   ├── cmd/server/           # entrypoint, CORS, security headers, rate limit
│   └── internal/             # auth, dashboard, payment, analytics, uploads, virty
├── services/vision/          # FastAPI ekstraksi pakaian & generator .glb
├── supabase/migrations/      # skema SQL 0001 sampai 0009 (PostGIS, RLS, storage)
└── docs/
    ├── PRD.md                # kebutuhan produk & ruang lingkup MVP
    ├── blueprint.md          # design system, arsitektur & urutan pengembangan
    ├── specs/                # spesifikasi 7 modul
    ├── screenshots/
    └── brand/
```

---

## Menjalankan secara lokal

**Prasyarat:** Node.js ≥ 20.9, Go ≥ 1.22, proyek Supabase dengan PostGIS dan migrasi di [`supabase/migrations`](supabase/migrations) (panduan: [`supabase/README.md`](supabase/README.md)). Python ≥ 3.11 hanya diperlukan untuk `services/vision`.

**1. Variabel lingkungan.** Salin lalu isi:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

| Berkas | Variabel penting |
|---|---|
| `backend/.env` | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `FRONTEND_URL`, `MIDTRANS_SERVER_KEY`, `MIDTRANS_IS_PRODUCTION=false`, `VOUCHER_HMAC_SECRET`, `AI_PROVIDER`, `AI_API_KEY`, `AI_MODEL`, `GROQ_API_KEY` |
| `frontend/.env.local` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`, `OPENAI_API_KEY` (opsional) |

**2. Jalankan**

```bash
# Backend (http://localhost:8080)
cd backend && go run ./cmd/server

# Frontend (http://localhost:3000)
cd frontend && npm install && npm run dev
```

**3. Uji**

```bash
cd backend && go test ./...
cd frontend && npm run typecheck && npm run build
cd services/vision && pytest
```

---

## Deployment

| Layanan | Platform | Catatan |
|---|---|---|
| Frontend | Vercel | Root directory `frontend`, env `NEXT_PUBLIC_*` dan `OPENAI_API_KEY` |
| Backend | Railway (region Singapura) | Root directory `backend`, dibangun otomatis dari `cmd/server`, health check `/health` |
| Database & auth | Supabase | Redirect URL OAuth: `https://<domain-frontend>/auth/callback` |
| Pembayaran | Midtrans Sandbox | Notification URL: `https://<domain-backend>/api/v1/payments/midtrans-webhook` |

---

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Visi produk, persona, alur pengguna, dan batasan MVP |
| [`docs/blueprint.md`](docs/blueprint.md) | Design system, palet warna, tipografi, arsitektur, dan standar kode |
| [`docs/specs/landing.md`](docs/specs/landing.md) | Landing page 3D, splash screen, transisi awan, demo Virty |
| [`docs/specs/virtual.md`](docs/specs/virtual.md) | 10 template pakaian `.glb`, ruang butik, ekstraksi warna & motif |
| [`docs/specs/dashboard.md`](docs/specs/dashboard.md) | Peta spasial 3D, buat/ubah toko, manajemen produk |
| [`docs/specs/store.md`](docs/specs/store.md) | Butik 3D, keranjang, desain toko, mode pagi/malam, kasir |
| [`docs/specs/fitting.md`](docs/specs/fitting.md) | Ruang coba kamera AR & foto |
| [`docs/specs/payment.md`](docs/specs/payment.md) | Midtrans Snap, webhook, voucher QR, penukaran |
| [`docs/specs/virty.md`](docs/specs/virty.md) | Asisten Virty, function calling, speech-to-text |
| [`supabase/README.md`](supabase/README.md) | Migrasi SQL, RLS storage, dan setup Google OAuth |
