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
MIDTRANS_MERCHANT_ID=Gxxxxxxxxx
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxxxxxxxxxx   # HANYA di sisi Backend!
VITE_MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxxxx    # Aman untuk Frontend Snap.js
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

### Langkah 1 — Buat Pesanan & Minta Snap Token (`POST /api/orders/checkout`)
1. Frontend (dari Meja Kasir 3D di `store.md`) mengirimkan `store_id`, daftar `{ product_id, selected_size, selected_color, quantity }`, serta catatan pembeli.
2. **Validasi Wajib di Backend (Anti-Manipulasi Harga):**
   - Ambil data produk langsung dari tabel `products` berdasarkan `product_id` & pastikan semuanya milik `store_id` yang sama.
   - Cek ketersediaan stok (`product.stock >= quantity`); tolak bila stok tidak mencukupi.
   - Hitung ulang seluruh harga, potongan diskon (`discount_percent`), `subtotal`, `discount_total`, dan `grand_total` **di sisi server** (jangan pernah mempercayai total harga yang dikirim dari frontend).
3. Buat `order_code` unik (contoh: `ORD-20261208-7F3A9C`), simpan record ke tabel `orders` (`payment_status = 'pending'`) dan `order_items`.
4. Panggil Midtrans Snap API dengan `transaction_details: { order_id: order_code, gross_amount: grand_total }`, `item_details`, dan `customer_details`.
5. Simpan `snap_token` & `snap_redirect_url` pada tabel `orders`, lalu kirim `{ order_code, snap_token }` ke frontend.

### Langkah 2 — Pembayaran Langsung di Web (Midtrans Snap Popup)
- Frontend memanggil `window.snap.pay(snap_token, { onSuccess, onPending, onError, onClose })`:
  - **`onSuccess`:** Tampilkan status *"Memverifikasi pembayaran..."* lalu panggil `GET /api/orders/:orderCode/sync-status` (atau tunggu push/polling singkat) hingga status resmi di database berubah menjadi `paid` dan voucher muncul.
  - **`onPending`:** Tampilkan status *"Menunggu Pembayaran"* (misal pembeli memilih VA/QRIS) dengan instruksi cara bayar + tombol **"Cek Status Pembayaran"** dan **"Lanjutkan Bayar"**.
  - **`onClose`:** Pesanan tetap tersimpan di halaman **"Pesanan & Voucher Saya"** dengan status `pending` sehingga bisa dilanjutkan bayar sebelum kadaluarsa.

### Langkah 3 — Auto-Update Status via Midtrans Webhook (`POST /api/payments/midtrans-webhook`)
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

### Langkah 4 — Endpoint Sinkronisasi Status Aktif (`GET /api/orders/:orderCode/sync-status`)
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

### B. Tampilan Digital Voucher / Receipt / Resi (Sisi Pembeli)
Tampil otomatis setelah pembayaran sukses di Meja Kasir 3D **dan** tersimpan permanen di menu **"Pesanan & Voucher Saya"** pada Dashboard:
1. **Header Status:** Badge besar **`LUNAS (PAID)`** + badge status klaim (**`Siap Ditukar di Toko`** berwarna hijau / **`Sudah Ditukar`** berwarna abu-abu dengan cap tanggal penukaran).
2. **Area QR Code & Kode Voucher:**
   - QR Code ukuran jelas untuk di-scan oleh pemilik toko.
   - Teks kode voucher besar (contoh: `VRT-8K4P-92MX`) + tombol **"Salin Kode"**.
   - Info masa berlaku penukaran (*"Tunjukkan QR/kode ini ke toko sebelum [Tanggal]"*).
3. **Info Toko Tujuan Penukaran (Terhubung Data Spasial `dashboard.md`):**
   - Nama Toko, foto toko, alamat lengkap.
   - Tombol **"Lihat Lokasi di Peta Dashboard"** dan **"Buka Rute Google Maps"** (menggunakan koordinat `latitude, longitude` spasial toko).
4. **Rincian Struk / Receipt Pembelian:**
   - Nomor Order (`ORD-...`), tanggal & waktu bayar, metode pembayaran (misal `QRIS` / `BCA Virtual Account`).
   - Daftar lengkap barang yang dibeli: nama barang, ukuran, warna, jumlah, harga satuan, diskon, subtotal per item, total hemat diskon, dan **Total Dibayar**.
5. **Aksi Tambahan:**
   - Tombol **"Unduh / Cetak Resi (PDF / PNG)"** agar bisa disimpan di galeri HP saat datang ke toko.
   - Tombol **"Beri Rating & Review Toko"** (aktif setelah lunas / setelah voucher ditukarkan).

### C. Panel Verifikasi & Penukaran Voucher (Sisi Pemilik Toko di Dashboard)
Tambahkan tab **"Verifikasi & Tukar Voucher"** khusus bagi pemilik toko di Dashboard (`dashboard.md`):
1. **Dua Cara Verifikasi Cepat:**
   - **Scan QR Code** langsung menggunakan kamera HP/laptop di browser (misal pakai `html5-qrcode`).
   - **Input Kode Voucher Manual** (ketik `VRT-8K4P-92MX` → klik **"Cek Voucher"**).
2. **Validasi Backend (`POST /api/vouchers/verify` & `POST /api/vouchers/redeem`):**
   - Pastikan pemilik toko yang login benar-benar pemilik toko tujuan voucher (`voucher.store_id === myStore.id`).
   - Pastikan `order.payment_status === 'paid'`, `voucher.redeem_status === 'active'`, dan belum kadaluarsa.
   - Jika valid, tampilkan layar konfirmasi detail barang yang wajib diserahkan ke pembeli (foto, nama barang, **ukuran**, **warna**, **jumlah**).
   - Pemilik toko klik **"Konfirmasi Serah Terima Barang (Tukar Voucher)"** → sistem mengunci voucher menjadi **`redeemed`**, mencatat `redeemed_at` & `redeemed_by`, sehingga voucher tidak dapat disalahgunakan lagi!
3. **Riwayat Pesanan & Penukaran Toko:** Pemilik toko juga bisa melihat daftar seluruh transaksi masuk (Pending / Lunas Siap Diambil / Sudah Ditukar) beserta ringkasan omzet tokonya.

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
├── server/ (atau api/)
│   └── payments/
│       ├── midtransClient.ts       # Konfigurasi Snap & Status API (Sandbox/Production)
│       ├── checkoutRoute.ts        # POST /api/orders/checkout (validasi stok & hitung harga server-side)
│       ├── webhookRoute.ts         # POST /api/payments/midtrans-webhook (verifikasi SHA-512 + idempoten)
│       ├── syncStatusRoute.ts      # GET /api/orders/:orderCode/sync-status (fallback sync ke Midtrans)
│       ├── finalizeOrderService.ts # Transaksi DB: set paid -> kurangi stok -> generate voucher & QR sig
│       └── voucherRoute.ts         # GET /api/vouchers/my, POST /api/vouchers/verify, POST /api/vouchers/redeem
└── src/
    └── payment/
        ├── MidtransSnapLoader.ts   # Dynamic loader snap.js Sandbox + trigger window.snap.pay()
        ├── ReceiptVoucherCard.ts   # Tampilan Digital Voucher/Resi + QR Code + Cetak/Unduh + Rute Peta Toko
        ├── MyOrdersVoucherPage.ts  # Halaman "Pesanan & Voucher Saya" di Dashboard pembeli
        └── StoreVoucherScanner.ts  # Panel Scan QR / Input Kode Voucher untuk pemilik toko
```

### Checklist Kriteria Selesai (*Definition of Done*):
- [ ] Checkout dari Meja Kasir 3D langsung membuka **Midtrans Snap (Sandbox)** di dalam web tanpa meninggalkan halaman.
- [ ] Harga, diskon, dan ketersediaan stok divalidasi & dihitung ulang di sisi server sebelum membuat transaksi Midtrans.
- [ ] Pembayaran yang diselesaikan di **Midtrans Payment Simulator** otomatis mengubah status order menjadi **`paid`** lewat **Webhook terverifikasi SHA-512** (serta didukung endpoint `/sync-status` untuk testing lokal tanpa tunnel).
- [ ] Proses finalisasi bersifat **idempoten** (stok tidak berkurang ganda meskipun webhook terkirim lebih dari sekali).
- [ ] Begitu `paid`, pembeli langsung mendapatkan **Digital Voucher / Receipt / Resi** berisi **QR Code, Kode Unik, rincian barang, status lunas, tombol unduh/cetak, dan link lokasi toko fisik**.
- [ ] Pemilik toko dapat memverifikasi (via Scan QR atau ketik kode) dan menandai voucher sebagai **`redeemed`** di Dashboard sehingga setiap voucher hanya bisa ditukarkan **satu kali**.
