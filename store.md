# Instruksi Pengalaman Toko Virtual 3D: First-Person POV, Keranjang 3D Interaktif, Mode Pagi/Malam Realistis & Checkout Kasir

> **Cara Pakai Dokumen Ini:**  
> Berikan file `store.md` ini (bersama `virtual.md`, `dashboard.md`, `landing.md`, dan `virty.md`) kepada AI Coding Agent. Dokumen ini mengatur **pengalaman imersif pengunjung di dalam Toko Virtual 3D**: sudut pandang orang pertama (*First-Person POV*) membawa keranjang belanja 3D, animasi & visualisasi isi keranjang, pencahayaan realistis **Light Mode (Pagi Hari)** vs **Dark Mode (Malam Hari)**, hingga berjalan ke **Meja Kasir 3D** dan menyelesaikan pembayaran otomatis via **Midtrans**.

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior 3D Gameplay & Lighting Technical Artist + Fullstack Web Engineer** (ahli Three.js First-Person Controller, PBR Lighting & Post-Processing Bloom, Viewmodel Animation, serta integrasi Midtrans Payment Gateway).

Tugasmu adalah menyempurnakan ruang Toko Virtual 3D (dari `virtual.md`) agar memiliki pengalaman belanja yang terasa nyata:
1. **First-Person POV Membawa Keranjang Belanja 3D:** User menjelajah toko dari sudut pandang orang pertama sambil membawa keranjang belanja 3D di tangan.
2. **Animasi Tambah Item & Visualisasi Isi/Jumlah di Keranjang 3D:** Saat produk ditambahkan ke keranjang, produk meluncur animatif masuk ke keranjang dan tumpukan item 3D serta angka jumlahnya langsung tampak di dalam keranjang.
3. **Realistis Light Mode (Pagi Hari) & Dark Mode (Malam Hari):** Kondisi langit di jendela besar, bayangan, serta lampu interior butik (track spotlights, LED strip rak, lampu kasir, bloom, refleksi kaca) berubah secara realistis mengikuti mode siang/malam.
4. **Berjalan ke Meja Kasir 3D & Pembayaran Otomatis:** Pengunjung berjalan ke Meja Kasir 3D di dalam toko, meletakkan keranjang, lalu membayar otomatis menggunakan **Midtrans Snap (Sandbox/Production)** yang meng-update status lunas via webhook, mengurangi stok database, dan menawarkan pemberian rating/review toko.

---

## 1. First-Person POV Controller & Keranjang Belanja 3D (*Held Viewmodel*)

### A. Kontrol Kamera Orang Pertama (*First-Person POV*)
- **Tinggi Mata Realistis:** Posisi kamera berada di `Y = 1.65 m` (tinggi mata dewasa) dengan `FOV = 60°`.
- **Navigasi Halus (Desktop & Mobile):**
  - **Desktop:** Gerak jalan dengan `W A S D` atau tombol panah, tengok sekeliling dengan *click-drag* mouse (atau opsional *Pointer Lock* saat mode bebas), plus *click-on-floor* untuk berjalan otomatis ke titik yang diklik.
  - **Mobile / Touch:** Virtual joystick kiri untuk berjalan + geser layar kanan untuk melihat sekeliling, serta tombol cepat *Quick Teleport* ke 10 rak & Kasir.
  - **Wajib Landscape (khusus toko 3D):** Di HP/tablet, toko 3D hanya bisa dipakai dalam orientasi landscape, **tanpa gestur atau tombol tambahan**. Deteksi dilakukan di `BoutiqueExperience` (`portraitBlocked`) dengan mengukur **kotak toko** memakai `ResizeObserver`, bukan media query: overlay muncul bila tinggi > lebar **dan** salah satu sinyal berikut benar — `any-pointer: coarse`, `navigator.maxTouchPoints > 0`, atau lebar kotak ≤ 560 px (sinyal terakhir agar **emulator ponsel di Chrome/extension** ikut terdeteksi, karena emulator tidak mengubah `pointer` menjadi `coarse` dan iframe-nya bisa mewarisi orientasi jendela luar). Begitu diputar ke landscape, overlay hilang sendiri tanpa reload. Pendekatan ini dipilih karena `screen.orientation.lock` hanya jalan saat fullscreen dan fullscreen wajib gestur user (serta tidak tersedia di iOS Safari), sedangkan manifest PWA `orientation` berlaku app-wide sehingga dashboard, profil, dan ruang coba ikut terkunci. Overlay menyediakan tautan **"Kembali ke peta"** supaya user tidak terjebak saat perangkat tidak bisa diputar. **Ruang coba tidak dibatasi** — tetap bebas portrait/landscape. Preview tertanam di landing (`embedded`) tidak menampilkan overlay. Laptop tidak terpengaruh karena jendela desktop normal berbentuk landscape; jendela desktop yang sengaja dibuat sempit (≤ 560 px) dan lebih tinggi daripada lebar akan menampilkan overlay yang sama, sesuai perilaku "kotak ponsel". **Gaya overlay:** ikon ponsel + busur rotasi di kiri dan teks kapital "Putar perangkatmu" di kanan; mode gelap memakai latar hitam dengan teks/ikon putih, mode terang memakai latar putih dengan teks/ikon hitam (ikon mewarisi `color` lewat `currentColor`).
  - **Deteksi Aksesori & Mode Kontrol Manual:** Tablet yang dipasangi mouse/keyboard Bluetooth/USB diperlakukan seperti desktop (joystick hilang, panduan WASD tampil) lewat `use-external-input.ts`. Mouse terdeteksi real-time via `any-pointer: fine`; keyboard dari keydown fisik, dan dianggap lepas setelah idle 15 detik + sentuhan layar, atau saat tab kembali terlihat. Tombol mode di header (siklus **Otomatis → Sentuh → Keyboard+mouse**, tersimpan di `localStorage` kunci `virtualy-input-mode`) mengalahkan deteksi bila user memilih manual.
- **Imersi Langkah (*Head-Bob & Collision*):**
  - Tambahkan efek *head-bob* lembut saat bergerak (`sin(walkTime)` amplitudo kecil `±0.025 m`) agar terasa benar-benar berjalan.
  - Terapkan *bounding-box collision* terhadap dinding toko, jendela besar, ke-10 unit rak/island display, dan meja kasir supaya kamera tidak pernah menembus objek.

### B. Keranjang Belanja 3D di Tangan User (*First-Person Viewmodel*)
- Buat model **Keranjang Belanja Butik 3D** (keranjang kawat logam *matte-black/warm-gold* atau anyaman estetik dengan pegangan atas yang melengkung) dan pasang sebagai anak kamera (*attached viewmodel* di posisi kanan-bawah pandangan, misal lokal kamera `x: +0.34, y: -0.32, z: -0.62`).
- **Gerakan Alami (*Sway & Inertia*):**
  - Saat user menoleh kiri/kanan, keranjang mengikuti dengan sedikit *lag/inertia* lembut (terasa punya bobot).
  - Saat user berjalan, keranjang ikut berayun tipis seirama *head-bob*.
- **Interaksi Keranjang:**
  - Mengklik keranjang (atau menekan tombol `B` / ikon keranjang di HUD) mengangkat keranjang sedikit lebih dekat ke tengah pandangan sambil membuka **Drawer Isi Keranjang** (daftar item, tombol `+` / `-` jumlah, tombol hapus item, subtotal & diskon, serta tombol **"Arahkan ke Kasir"**).

---

## 2. Animasi Tambah Item & Visualisasi Jumlah di Dalam Keranjang 3D

Setiap kali user mengklik produk 3D di rak, memilih ukuran & jumlah, lalu menekan **"Masukkan ke Keranjang"**:

1. **Animasi Terbang Masuk ke Keranjang (*Parabolic Fly-to-Basket*):**
   - Spawn kloning miniatur objek pakaian/sepatu tersebut (membawa **warna dominan & tekstur motif persis produk itu** dari `virtual.md`).
   - Animasikan objek melesat dari posisi rak menuju bagian dalam keranjang 3D di tangan user mengikuti lintasan kurva melengkung (*Quadratic Bezier Arc*, durasi `~0.65 detik`) sambil berputar ringan dan mengecil proporsional ke ukuran isi keranjang.
   - Saat menyentuh keranjang: picu animasi **recoil / bounce lembut** pada keranjang (`scale` & `position.y` memantul halus) + efek partikel kilau kecil (*sparkle burst*) + efek suara *soft pop* (opsional bisa di-mute).
2. **Visualisasi Fisik Tumpukan Barang di Dalam Keranjang 3D:**
   - Di bagian dalam keranjang 3D, sediakan slot susunan tumpukan 3D (`basketSlots[]`):
     - Untuk **pakaian** (kategori 1–4 & 6–10): munculkan mesh **lipatan kain 3D (*folded cloth stack*)** yang menggunakan warna & tekstur motif persis milik produk yang ditambahkan!
     - Untuk **sepatu** (kategori 5): munculkan mesh **kotak sepatu / sepatu mini 3D** dengan aksen warna produknya.
   - **Visualisasi Jumlah (*Quantity Reflection*):**
     - Jika user menambahkan 3 baju (atau 1 baju dengan `qty = 3`), visualisasi di dalam keranjang menampilkan tumpukan bertambah sesuai jumlah item (tampilkan secara fisik hingga maksimal **12 tumpukan rapi** di dalam keranjang agar tidak meluber/tembus keluar keranjang).
     - Pasang **3D Counter Badge / Tag Jumlah** yang jelas di sisi depan/pegangan keranjang (misal menggunakan *CanvasTexture* dinamis atau HTML CSS2D label kecil menempel di keranjang) yang menampilkan angka total item (contoh: `3 item`, `12 item`) dan langsung berdenyut (*pulse*) tiap kali jumlah bertambah atau berkurang!
   - **Saat Item Dikurangi / Dihapus:** Objek lipatan kain/kotak terakhir untuk produk tersebut melesat keluar/menghilang (*scale-out*) dari dalam keranjang dan angka badge otomatis turun.

---

## 3. Pencahayaan & Atmosfer Realistis: Light Mode (Pagi Hari) vs Dark Mode (Malam Hari)

Toko Virtual 3D wajib tersinkronisasi dengan tema web (**Light Mode / Dark Mode**) sekaligus menyediakan tombol toggle langsung di pojok atas HUD toko (**☀️ Pagi** / **🌙 Malam**) dengan **transisi mulus (`lerp` 1.2 detik)** pada warna langit, intensitas lampu, dan *exposure* renderer.

### A. Light Mode — Suasana Pagi Hari (*Crisp Morning Sunlight*)
- **Pemandangan di Jendela Besar (`Z = -5.5`):**
  - Langit pagi cerah dengan gradasi biru langit lembut ke krem matahari terbit (`#87CEEB` → `#FFF3D6`).
  - Matahari pagi tampak rendah-hangat di luar jendela, awan putih lembut bergerak pelan, permukaan danau berkilau terang, pepohonan & pegunungan tampak cerah segar dengan kabut pagi tipis.
- **Pencahayaan Interior:**
  - `DirectionalLight` (cahaya matahari pagi hangat `#FFF5E4`, intensitas tinggi) menembus jendela kaca panorama dan menghasilkan **bayangan lembut (*PCFSoftShadowMap*)** bingkai jendela & rak pakaian di atas lantai kayu oak.
  - `HemisphereLight` terang alami (langit biru muda + pantulan lantai kayu hangat).
  - **Lampu Plafon & LED Strip Butik:** Dalam keadaan **mati / redup alami** (`emissiveIntensity: 0.05`, spotlight mati) karena ruangan sudah diterangi penuh oleh cahaya matahari pagi yang masuk lewat jendela besar.
  - `ACESFilmicToneMapping` dengan *exposure* seimbang (`~1.05`) agar warna pakaian tidak *washed out*.

### B. Dark Mode — Suasana Malam Hari (*Realistic Illuminated Night Boutique*)
- **Pemandangan di Jendela Besar (`Z = -5.5`):**
  - Langit malam biru indigo pekat (`#070B1E` → `#162244`) lengkap dengan **bintang-bintang halus (*starfield*)** dan **bulan purnama/sabit lembut** yang bersinar di luar jendela.
  - Pegunungan & pepohonan menjadi siluet gelap malam, sementara tepian danau di kejauhan memiliki **titik-titik lampu hangat kota/villa** yang memantul berkilauan lembut di atas permukaan air danau!
- **Pencahayaan Interior Realistis (Lampu Toko Menyala Penuh!):**
  - Cahaya matahari dimatikan, diganti `DirectionalLight` cahaya bulan redup kebiruan (`#8CA8E8`, intensitas rendah) dari luar jendela.
  - **Lampu Plafon (*Track Spotlights*) Menyala:** Setiap unit dari 10 rak pakaian & area podium sepatu disorot lampu sorot plafon berwarna *warm white / tungsten* (`#FFD9A8`, `3000K`–`3500K`) dengan kerucut cahaya lembut (*soft volumetric light cone* transparan) dan bayangan realistis sehingga pakaian justru terlihat seperti butik mewah di malam hari.
  - **LED Strip & Cove Lighting Menyala:** Garis lampu LED tersembunyi di bawah papan label rak, pinggiran plafon, dasar podium sepatu, dan bawah meja kasir menyala hangat (`emissive: #FFCC88`, `emissiveIntensity: 1.8`).
  - **Lampu Gantung Meja Kasir (*Pendant Lamps*):** 2–3 lampu gantung estetik di atas Meja Kasir menyala terang hangat menjadi penanda visual alami bagi pembeli.
  - **Selective Post-Processing Bloom (`UnrealBloomPass`):** Berikan efek *bloom* halus (threshold tinggi agar hanya bohlam lampu, LED strip, bulan, dan bintang yang berpendar, bukan pakaiannya) untuk kesan foto-realistis.
  - **Refleksi Kaca Jendela Malam:** Tingkatkan reflektivitas tipis pada kaca jendela besar saat malam hari agar ruangan yang terang sedikit memantul secara natural di permukaan kaca.

---

## 4. Meja Kasir 3D & Alur Pembayaran Otomatis (Midtrans)

### A. Desain & Penempatan Meja Kasir 3D di Dalam Toko
- Letakkan **Meja Kasir Butik 3D** di area depan-samping toko (misal `X = -3.8, Z = +4.4`, dekat pintu masuk agar tidak menghalangi rak pakaian maupun pandangan ke jendela besar).
- **Detail Meja Kasir:** Meja kayu oak & marmer minimalis, komputer kasir/POS dengan layar menyala, mesin EDC/QRIS kecil di meja, lampu gantung kasir di atasnya, papan kecil bertuliskan **"KASIR / CHECKOUT"**, serta **maskot Virty** yang ramah bertengger di samping monitor kasir menyambut pembeli yang akan membayar!
- **Penunjuk Arah ke Kasir (*Guided Wayfinding*):**
  - Begitu jumlah item di keranjang `>= 1`, tampilkan penanda halus (*floating subtle beacon*) di atas Meja Kasir + garis titik cahaya lembut di lantai (opsional) serta tombol HUD **"Jalan ke Kasir →"** yang bisa menggerakkan POV user berjalan otomatis menuju depan Meja Kasir.

### B. Interaksi di Meja Kasir & Proses Pembayaran
1. **Mendekati atau Mengklik Meja Kasir:**
   - Saat user berada dalam jarak `≤ 2.2 m` dari Meja Kasir, muncul prompt interaktif: **`[E] atau Klik Meja Kasir untuk Membayar`**.
   - Ketika diaktifkan:
     - **Animasi Meletakkan Keranjang:** Keranjang 3D di tangan user meluncur halus dan diletakkan di atas permukaan Meja Kasir (*countertop*), kamera sedikit fokus ke meja kasir & layar kasir.
     - Membuka **Modal Checkout Kasir** yang menampilkan:
       - Nama Toko & daftar seluruh item di keranjang (foto, nama barang, ukuran, warna, jumlah, harga asli, diskon, harga akhir per item).
       - Total Hemat Diskon & **Grand Total Pembayaran**.
       - Input singkat info penerima / catatan pesanan (nama, nomor WA/HP, alamat pengiriman atau opsi *Ambil di Toko*).
2. **Integrasi Pembayaran Otomatis — Midtrans Snap (Sandbox / Production):**
   - User menekan tombol **"Bayar Sekarang"**.
   - Frontend memanggil `POST /api/orders/checkout` dengan daftar item keranjang & `store_id`.
   - Backend memvalidasi ketersediaan stok di database, menghitung total harga & diskon secara aman di sisi server (tidak percaya harga dari frontend!), membuat record `orders` dengan status `pending`, lalu memanggil **Midtrans Snap API** (`https://app.sandbox.midtrans.com/snap/v1/transactions` untuk mode Sandbox) untuk mendapatkan `snap_token`.
   - Frontend memunculkan popup **Midtrans Snap** (`window.snap.pay(snap_token)`) sehingga user bisa membayar via QRIS, Virtual Account, GoPay/ShopeePay, dll.
3. **Auto-Update Status Lunas via Webhook (Tanpa Upload Bukti Bayar):**
   - Sediakan endpoint `POST /api/payments/midtrans-webhook` yang memverifikasi **SHA-512 `signature_key`** dari Midtrans.
   - Ketika status transaksi `settlement` / `capture`:
     - Update status order di database otomatis menjadi **`paid`**.
     - **Otomatis kurangi `products.stock`** di database sesuai jumlah yang dibeli (dan refresh tampilan rak 3D bila ada produk yang stoknya menjadi `0`).
4. **Selebrasi Setelah Pembayaran Berhasil:**
   - Keranjang belanja 3D di meja kasir berubah menjadi **Kantong Belanja Butik (*3D Paper Shopping Bag*)** + animasi perayaan singkat dari Virty di kasir!
   - Tampilkan **Struk Digital Pembelian** (nomor order, status `LUNAS`, daftar barang, total bayar) + tombol opsional **"Beri Rating & Review untuk Toko Ini"** (langsung menyimpan ke `store_reviews` & meng-update rating toko di Peta Mapbox `dashboard.md`!).

---

## 5. Skema Tambahan Database untuk Pesanan & Pembayaran

```sql
-- 1. Tabel Pesanan (Orders)
CREATE TABLE orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code          VARCHAR(40) UNIQUE NOT NULL, -- order_id yang dikirim ke Midtrans
  store_id            UUID NOT NULL REFERENCES stores(id),
  buyer_id            UUID NOT NULL REFERENCES users(id),
  subtotal            INTEGER NOT NULL,
  discount_total      INTEGER NOT NULL DEFAULT 0,
  grand_total         INTEGER NOT NULL,
  payment_status      VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | paid | expired | failed | cancelled
  payment_method      VARCHAR(40),
  midtrans_snap_token TEXT,
  paid_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabel Item Pesanan (Order Items)
CREATE TABLE order_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id          UUID NOT NULL REFERENCES products(id),
  product_name        VARCHAR(180) NOT NULL,
  selected_size       VARCHAR(20),
  selected_color      VARCHAR(60),
  unit_price          INTEGER NOT NULL,
  discount_percent    NUMERIC(5,2) NOT NULL DEFAULT 0,
  quantity            INTEGER NOT NULL CHECK (quantity > 0),
  line_total          INTEGER NOT NULL
);
```

---

## 6. Struktur Modul & Checklist Kriteria Selesai (*Definition of Done*)

```text
├── server/ (atau api/)
│   └── payments/
│       ├── checkoutRoute.ts        # POST /api/orders/checkout -> validasi stok & buat Midtrans Snap token
│       └── midtransWebhook.ts      # POST /api/payments/midtrans-webhook -> verifikasi signature, auto-paid & kurangi stok
└── src/
    └── store3d/
        ├── FirstPersonController.ts # POV orang pertama (WASD/touch, look, head-bob, collision)
        ├── ShoppingBasket3D.ts      # Model keranjang 3D melekat di kamera, animasi terbang item, tumpukan 3D & badge jumlah
        ├── DayNightLighting.ts      # Sistem Light Mode (Pagi) & Dark Mode (Malam: spotlight, LED strip, bintang, bloom)
        ├── CashierCounter3D.ts      # Meja kasir 3D, Virty kasir, beacon penunjuk arah, animasi taruh keranjang & paper bag
        └── CheckoutModal.ts         # Ringkasan keranjang kasir, integrasi Midtrans Snap, struk digital & prompt review
```

### Checklist Kriteria Selesai:
- [ ] Saat masuk ke Toko Virtual 3D, kamera menggunakan **First-Person POV** (`Y = 1.65 m`) dengan navigasi halus, *collision*, dan **keranjang belanja 3D** yang terbawa di tangan user.
- [ ] Menambah produk ke keranjang memicu **animasi objek terbang masuk ke keranjang** dan memvisualisasikan **tumpukan item 3D** (berwarna/bermotif sesuai produk) serta **angka jumlah item** pada keranjang secara akurat (termasuk saat item dikurangi/dihapus).
- [ ] **Light Mode (Pagi Hari)** menampilkan pemandangan pagi cerah di jendela besar & cahaya matahari masuk menyinari interior, sementara lampu toko redup/mati secara alami.
- [ ] **Dark Mode (Malam Hari)** menampilkan langit malam berbintang/bulan + pantulan lampu danau di jendela besar, serta **menyalakan seluruh lampu interior toko secara realistis** (*track spotlights*, LED strip rak, lampu kasir, efek *bloom* lembut, & refleksi kaca).
- [ ] Terdapat **Meja Kasir 3D** yang dapat dihampiri user untuk meletakkan keranjang dan melakukan pembayaran otomatis menggunakan **Midtrans Snap (Sandbox)**, di mana status berubah otomatis menjadi `paid` via webhook, stok produk berkurang, muncul struk digital, dan user dapat langsung memberi rating/review toko.
