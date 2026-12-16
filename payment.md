# Instruksi Implementasi Payment Gateway Midtrans (Sandbox), Auto-Update Status & Voucher/Resi Penukaran Toko

> **Cara Pakai Dokumen Ini:**  
> Berikan file `payment.md` ini (bersama `virtual.md`, `landing.md`, `dashboard.md`, `virty.md`, dan `store.md`) kepada AI Coding Agent. Dokumen ini mengatur alur pembayaran langsung di web menggunakan **Midtrans Snap (mode Sandbox)**, **pembaruan status otomatis tanpa upload bukti bayar**, pengurangan stok otomatis, hingga penerbitan **Voucher / Receipt / Resi Digital (QR Code + Kode Unik)** yang dapat ditukarkan langsung ke toko fisik UMKM.

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior Backend Payment & Fullstack Engineer** (ahli Midtrans Snap API, Webhook Security SHA-512, database transactions & idempotency, serta sistem O2O Digital Voucher/Receipt).

Tugasmu adalah membangun sistem pembayaran end-to-end yang terhubung langsung dengan **Meja Kasir 3D (`store.md`)** dan **Dashboard Toko (`dashboard.md`)**:
1. **Pembayaran Langsung di Web (Midtrans Snap Sandbox):** Pembeli dapat membayar langsung dari halaman web tanpa keluar ke aplikasi lain (mendukung QRIS, Virtual Account Bank, GoPay, ShopeePay, kartu kredit, gerai ritel di mode Sandbox).
2. **Auto-Update Status Pembayaran (Tanpa Upload Bukti Bayar):** Status pesanan otomatis berubah dari `pending` menjadi `paid` melalui **Midtrans Webhook** (plus sinkronisasi status server-side untuk kemudahan testing lokal), sekaligus otomatis mengurangi stok produk di database & memperbarui rak 3D.
3. **Penerbitan Otomatis Voucher / Receipt / Resi Penukaran Toko:** Begitu lunas, pembeli langsung memperoleh **Struk & Voucher Digital (QR Code + Kode Resi Unik)** lengkap dengan alamat/lokasi spasial toko untuk ditukarkan langsung saat mengambil barang di toko fisik.
4. **Verifikasi & Klaim Voucher oleh Pemilik Toko:** Pemilik toko dapat memvalidasi QR / kode resi pembeli di Dashboard untuk menyerahkan barang dan menandai voucher sebagai `redeemed` (mencegah penukaran ganda).

---

## 1. Konfigurasi Midtrans Sandbox & Variabel Lingkungan

Gunakan **Midtrans Sandbox** secara default selama pengembangan, dengan satu flag env agar mudah beralih ke Production saat go-live:

```env
# Midtrans Configuration
MIDTRANS_IS_PRODUCTION=false
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxxxxxxxxxx        # HANYA di backend Go
VOUCHER_HMAC_SECRET=ganti-dengan-rahasia-acak-minimal-32    # HANYA di backend Go
NEXT_PUBLIC_MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxxxx # Frontend Snap.js
NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION=false
```

### Endpoint & Script Midtrans (Sandbox vs Production)
- **Frontend Snap JS:**
  - Sandbox: `https://app.sandbox.midtrans.com/snap/snap.js` (dengan atribut `data-client-key`)
  - Production: `https://app.midtrans.com/snap/snap.js`
- **Backend Create Snap Token:**
  - Sandbox: `POST https://app.sandbox.midtrans.com/snap/v1/transactions`
  - Production: `POST https://app.midtrans.com/snap/v1/transactions`
- **Backend Get Status API (Fallback Sync):**
  - Sandbox: `GET https://api.sandbox.midtrans.com/v2/{order_id}/status`
  - Production: `GET https://api.midtrans.com/v2/{order_id}/status`
- **Otentikasi Backend ke Midtrans:** HTTP Basic Auth `Authorization: Basic base64(MIDTRANS_SERVER_KEY + ":")`.
- **Simulator Testing Pembayaran:** `https://simulator.sandbox.midtrans.com/` (untuk menyimulasikan bayar VA/QRIS/e-wallet gratis tanpa uang asli).

---

## 2. Alur Lengkap Pembayaran & Auto-Update Status

### Langkah 1 — Buat Pesanan & Minta Snap Token (`POST /api/v1/orders/checkout`)
1. Frontend (`CashierCheckout.tsx`) mengirimkan `store_id`, daftar `{ product_id, selected_size, selected_color, quantity }`, `recipient_name`, `recipient_phone` (WhatsApp format `62…`), dan `buyer_note` opsional.
2. **Validasi Wajib di Backend (Anti-Manipulasi Harga):**
   - Ambil data produk langsung dari tabel `products` berdasarkan `product_id` & pastikan semuanya milik `store_id` yang sama.
   - Cek ketersediaan stok (`product.stock >= quantity`); tolak bila stok tidak mencukupi.
   - Hitung ulang seluruh harga, potongan diskon (`discount_percent`), `subtotal`, `discount_total`, dan `grand_total` **di sisi server** (jangan pernah mempercayai total harga yang dikirim dari frontend).
3. Buat `order_code` unik (contoh: `ORD-20261208-7F3A9C`), simpan record ke tabel `orders` (`payment_status = 'pending'`) dan `order_items`.
4. Panggil Midtrans Snap API dengan `transaction_details: { order_id: order_code, gross_amount: grand_total }`, `item_details`, dan `customer_details`.
5. Simpan `snap_token` & `snap_redirect_url` pada tabel `orders`, lalu kirim respons order beserta `snap_token` ke frontend.

### Langkah 2 — Pembayaran Langsung di Web (Midtrans Snap Popup)
- Frontend memanggil `window.snap.pay(snap_token, { onSuccess, onPending, onError, onClose })`:
  - **`onSuccess`:** Memanggil `POST /api/v1/orders/{code}/sync-status` (dan polling singkat) hingga status resmi di database berubah menjadi `paid` dan struk/voucher muncul.
  - **`onPending`:** Menampilkan status *"Menunggu konfirmasi pembayaran"* beserta sinkronisasi otomatis berkala.
  - **`onClose`:** Pesanan tetap tersimpan di halaman **`/pesanan`** & **`/pesanan/[code]`** dengan status `pending` sehingga bisa dilanjutkan bayar sebelum kadaluarsa.

### Langkah 3 — Auto-Update Status via Midtrans Webhook (`POST /api/v1/payments/midtrans-webhook`)
Ini adalah jalur utama pembaruan status otomatis **tanpa perlu upload bukti transfer**:

1. **Verifikasi Signature SHA-512 (Wajib):**
   ```ts
   const expectedSignature = crypto
     .createHash("sha512")
     .update(`${order_id}${status_code}${gross_amount}${process.env.MIDTRANS_SERVER_KEY}`)
     .digest("hex");

   if (expectedSignature !== req.body.signature_key) {
     return res.status(403).json({ error: "Invalid Midtrans signature" });
   }
   ```
2. **Pemetaan Status Midtrans → Database:**
   - `transaction_status === "settlement"` **ATAU** (`transaction_status === "capture"` && `fraud_status === "accept"`) → **`paid`**
   - `transaction_status === "pending"` → **`pending`**
   - `transaction_status === "expire"` → **`expired`**
   - `transaction_status === "cancel"` atau `"deny"` → **`cancelled` / `failed`**
3. **Finalisasi Pembayaran Idempoten (Di Dalam Transaksi Database):**
   - **Idempotency Guard:** Karena Midtrans bisa mengirim webhook lebih dari satu kali untuk transaksi yang sama, pastikan blok finalisasi hanya dieksekusi jika `order.payment_status !== 'paid'`.
   - Saat transisi pertama kali menjadi `paid`:
     1. Update `orders.payment_status = 'paid'`, `orders.payment_method = payment_type`, dan `orders.paid_at = NOW()`.
     2. **Kurangi stok produk** (`products.stock = GREATEST(0, stock - item.quantity)`) untuk seluruh `order_items`.
     3. **Terbitkan otomatis 1 Voucher / Receipt / Resi Penukaran** pada tabel `order_vouchers` (kode unik + payload QR).
     4. Kirim event real-time (WebSocket / SSE / polling frontend) agar halaman web pembeli **otomatis berpindah dari layar menunggu ke tampilan Voucher & Resi Lunas** secara instan!
4. Selalu balas HTTP `200 OK` ke Midtrans setelah webhook diproses.

### Langkah 4 — Endpoint Sinkronisasi Status Aktif (`POST /api/v1/orders/{code}/sync-status`)
- Untuk mendukung **testing lokal di `localhost`** (jika developer belum menyalakan ngrok/Cloudflare Tunnel untuk webhook) sekaligus sebagai *safety net* apabila webhook terlambat:
  - Backend memanggil langsung `GET https://api.sandbox.midtrans.com/v2/{orderCode}/status` menggunakan `MIDTRANS_SERVER_KEY`.
  - Memproses hasil status menggunakan **fungsi finalisasi idempoten yang sama persis** dengan webhook.
  - Dengan mekanisme ganda (**Webhook + Server Sync**), status pembayaran dijamin selalu sinkron otomatis!

---

## 3. Sistem Voucher / Receipt / Resi Digital untuk Ditukarkan ke Toko

Begitu pembayaran berstatus `paid`, sistem menerbitkan **Digital Pickup Voucher & Receipt** yang berfungsi sebagai bukti lunas sekaligus tiket penukaran barang di toko fisik UMKM.

### A. Format Kode & Keamanan Voucher
- **Kode Resi / Voucher Unik (`voucher_code`):** Format mudah dibaca & diketik manual oleh kasir toko, contoh: `VRT-8K4P-92MX` (alfanumerik kapital tanpa karakter membingungkan seperti `O/0` atau `I/1`).
- **QR Code Penukaran:** Mengkodekan string JSON/token terverifikasi (misal `{ voucher_code, order_code, store_id, sig }`) menggunakan *HMAC-SHA256* agar QR tidak dapat dipalsukan.
- **Status Penukaran (`redeem_status`):**
  - `active` — Lunas & siap ditukarkan ke toko fisik.
  - `redeemed` — Sudah ditukarkan & barang telah diterima pembeli (tidak dapat dipakai dua kali).
  - `expired` — Melewati batas masa berlaku penukaran (default **30 hari** sejak `paid_at`).

### B. Tampilan Digital Voucher / Receipt / Resi (Sisi Pembeli — `/pesanan/[code]`)
Tampil otomatis setelah pembayaran sukses di Meja Kasir 3D (`CashierCheckout`) **dan** tersimpan permanen di halaman **`/pesanan`** & **`/pesanan/[code]`**:
1. **Header Status:** Badge besar **`LUNAS`** + status penukaran (`active` siap diambil / `redeemed` sudah ditukar / `expired`).
2. **Area QR Code & Kode Voucher:**
   - QR Code ukuran jelas untuk dipindai oleh pemilik toko.
   - Teks kode voucher unik (contoh: `VRT-8K4P-92MX`) + tombol salin kode.
3. **Info Toko Tujuan Penukaran:** Nama toko, alamat lengkap, dan tautan fokus lokasi toko ke peta `/dashboard`.
4. **Rincian Struk / Receipt Pembelian:** Nomor Order (`ORD-...`), tanggal & waktu bayar, daftar barang (nama, ukuran, warna, jumlah, harga, diskon, total).

### C. Panel Verifikasi & Penukaran Voucher (Sisi Pemilik Toko — `/dashboard/voucher`)
Tersedia halaman khusus pemilik toko di `/dashboard/voucher` untuk memverifikasi dan menukar voucher ambil-di-toko:
1. **Verifikasi Cepat:** Pemilik toko dapat mengetik atau memindai kode voucher (`VRT-8K4P-92MX`) maupun meminta bantuan **Virty** (`verify_voucher` / `redeem_voucher` 2-langkah).
2. **Validasi Backend (`POST /api/v1/vouchers/verify` & `POST /api/v1/vouchers/redeem`):**
   - Pastikan pemilik toko yang login benar-benar pemilik toko tujuan voucher (`voucher.store_id === store.id`).
   - Pastikan `order.payment_status === 'paid'`, `voucher.redeem_status === 'active'`, dan belum kadaluarsa.
   - Jika valid, tampilkan detail penerima dan daftar barang (**ukuran**, **warna**, **jumlah**) lalu konfirmasi tukar sehingga voucher terkunci permanen menjadi **`redeemed`** (sekali pakai).
3. **Analitik & Riwayat Pesanan Toko:** Pemilik toko melihat transaksi masuk toko di `/dashboard/voucher` (`GET /api/v1/stores/{storeID}/orders`) dan analitik omzet/produk terlaris di `/profile` (`GET /api/v1/stores/{storeID}/analytics`).

---

## 4. Skema Database Voucher / Resi (Melengkapi Tabel `orders` di `store.md`)

```sql
-- Tabel Voucher / Receipt / Resi Penukaran Toko
CREATE TABLE order_vouchers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        UUID UNIQUE NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  store_id        UUID NOT NULL REFERENCES stores(id),
  buyer_id        UUID NOT NULL REFERENCES users(id),
  voucher_code    VARCHAR(24) UNIQUE NOT NULL, -- contoh: VRT-8K4P-92MX
  qr_signature    VARCHAR(128) NOT NULL,       -- HMAC-SHA256 anti-pemalsuan
  redeem_status   VARCHAR(20) NOT NULL DEFAULT 'active', -- active | redeemed | expired
  expires_at      TIMESTAMPTZ NOT NULL,
  redeemed_at     TIMESTAMPTZ,
  redeemed_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_order_vouchers_code ON order_vouchers (voucher_code);
CREATE INDEX idx_order_vouchers_store ON order_vouchers (store_id, redeem_status);

-- Log Webhook Midtrans (Audit & Debugging)
CREATE TABLE payment_webhook_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code      VARCHAR(40) NOT NULL,
  transaction_id  VARCHAR(100),
  raw_status      VARCHAR(40),
  payload         JSONB NOT NULL,
  received_at     TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 5. Integrasi dengan AI Virty (`virty.md`) & Struktur Modul

- Tambahkan juga akses baca aman untuk **Virty AI** (opsional): pembeli dapat bertanya *"Virty, tampilkan voucher belanjaku yang belum ditukar"* atau pemilik toko bertanya *"Berapa pesanan yang sudah lunas hari ini di tokoku?"* (tetap divalidasi `buyer_id` / `owner_id` di backend).

```text
├── backend/internal/
│   ├── payment/
│   │   ├── handlers.go            # POST /api/v1/orders/checkout, webhook, sync-status, verify & redeem voucher
│   │   ├── midtrans.go            # Klien Snap & Status API (Sandbox/Production)
│   │   ├── pricing.go             # Validasi stok & kalkulasi diskon/total server-side
│   │   ├── voucher.go             # Generator kode & penanda tangan HMAC-SHA256 QR
│   │   └── postgres.go            # Transaksi DB idempoten & update stok
│   └── analytics/                 # Laporan omzet & produk terlaris toko (/api/v1/stores/{storeID}/analytics)
└── frontend/src/
    ├── app/
    │   ├── pesanan/               # /pesanan & /pesanan/[code] (daftar & detail struk/voucher QR pembeli)
    │   ├── dashboard/voucher/     # Verifikasi & penukaran voucher + riwayat pesanan toko
    │   └── profile/               # Profil pengguna & analitik penjualan pemilik toko
    ├── payment/orders.ts          # Client API checkout, Midtrans Snap loader, sync & voucher
    └── components/boutique/
        └── CashierCheckout.tsx    # Checkout kasir 3D + Spotlight Tour + struk QR
```

### Checklist Kriteria Selesai (*Definition of Done*):
- [x] Checkout dari Meja Kasir 3D langsung membuka **Midtrans Snap (Sandbox)** di dalam web tanpa meninggalkan halaman.
- [x] Harga, diskon, dan ketersediaan stok divalidasi & dihitung ulang di sisi server sebelum membuat transaksi Midtrans.
- [x] Pembayaran yang diselesaikan di **Midtrans Payment Simulator** otomatis mengubah status order menjadi **`paid`** lewat **Webhook terverifikasi SHA-512** (serta endpoint `POST /api/v1/orders/{code}/sync-status`).
- [x] Proses finalisasi bersifat **idempoten** dan stok produk berkurang atomik.
- [x] Pembeli menerima **Digital Voucher / Resi** (`/pesanan/[code]`) berisi QR Code HMAC, kode unik, rincian barang, status lunas, & rute lokasi toko.
- [x] Pemilik toko dapat memverifikasi dan menandai voucher sebagai **`redeemed`** di `/dashboard/voucher` atau lewat konfirmasi 2-langkah **Virty AI**.
