# Instruksi Pembuatan Landing Page 3D Interaktif (WebGL & Three.js) + Simulasi Toko Virtual 3D

> **Status & Cara Pakai Dokumen Ini:**  
> Dokumen `landing.md` ini (bersama `virtual.md` dan `blueprint.md`) adalah spesifikasi Landing Page **Virtualy** yang telah diperbarui mengikuti desain dan implementasi final. Mencakup **Splash Screen Royal Blue**, **Navbar Kapsul Kaca**, **Hero 3D dengan *mouse-parallax***, **transisi awan & kawanan burung**, perkenalan maskot **Virty**, showcase fitur, **Footer Ilustratif**, peluncur **`VirtyGaze`**, dan **Simulasi Toko Virtual 3D (`/simulation`)** berisi 10 jenis pakaian 3D.

---

## Peran & Tujuan Utama

Membangun **Landing Page 3D Interaktif berbasis WebGL & Three.js** yang menyatukan cerita visual, maskot **Virty**, showcase fitur, dan simulasi toko virtual yang dapat langsung dijelajahi:
1. **Splash Screen & Navbar Kapsul Kaca:** Layar pembuka animatif bernuansa Royal Blue (`#4169E1`) dengan logo `virtualy.` (`#FFFFFF` + titik `#8FCDF3`), musik latar butik, serta navbar kapsul kaca (*glassmorphism*) dengan kontrol audio (play/pause), pengalih tema **Pagi/Malam** (ikon matahari/bulan), dan tombol **Masuk**.
2. **Hero Section 3D dengan *Mouse-Parallax Camera*:** Panggung butik virtual 3D (`Brand Lokal Indonesia, Lebih Dekat Dijelajahi.`) dengan kamera bergerak halus mengikuti posisi kursor.
3. **Transisi Awan & Burung + Perkenalan Maskot "Virty":** Transisi lapisan awan dan kawanan burung saat *scroll* menuju bab cerita, perkenalan maskot burung **Virty** (dominan putih `#FFFFFF`, aksen `#4169E1` & `#8FCDF3`), serta peluncur **`VirtyGaze`** di pojok kanan bawah yang matanya melacak kursor.
4. **Bab Showcase Fitur:** Alur 4 langkah (*Cari toko → Coba gaya → Ambil langsung*), *Etalase Pembeli & Pemilik Toko* (beserta pratinjau peta **MapLibre GL JS** & katalog), *Fitting Room Preview*, *Pickup Pass* (`VL-24K8-7M`), *Virty Conversation Card*, FAQ, hingga **Footer Ilustratif** dengan Virty bertengger di atap.
5. **Simulasi Toko Virtual 3D (`/simulation`, Integrasi `virtual.md`):** Pengunjung dapat langsung masuk ke ruangan Toko Virtual 3D menghadap jendela panorama besar dengan **10 jenis pakaian 3D sudah otomatis ter-display** di rak kategorinya.

---

## Arsitektur Teknis & Stack Aktual

- **3D WebGL Engine:** **Three.js** (`^0.180.0`) + **`@react-three/fiber`** + **`@react-three/drei`** dengan lazy-loading, kontrol `prefers-reduced-motion`, serta `dispose()` teratur.
- **Animasi & Scroll Choreography:** **Framer Motion (`12.23.26`)** + `IntersectionObserver` + animasi CSS responsif (menggantikan GSAP ScrollTrigger).
- **Tipografi & Warna:** **`Bitter`** (`--font-brand`) untuk logo/judul + **`Poppins`** (`--font-poppins`) untuk teks antarmuka; palet `#4169E1`, `#8FCDF3`, `#CFEFF2`, `#6FA8E8`, `#1D3557`, `#FFFFFF`.
- **Spasial Map Preview:** Pratinjau lokasi & peta toko menggunakan **MapLibre GL JS (`^5.24.1`)** dan data demo lokal sehingga tidak tergantung token berbayar saat pengunjung menjelajah landing page.
- **Aset 3D & Gambar:**
  - 10 file template pakaian `.glb` dari `frontend/public/models/templates/` + `virty_mascot.glb`.
  - Aset maskot `frontend/public/images/virty/` (`head.webp`, `head-gaze.webp`, `sapaan.webp`).

---

## Alur Section Landing Page (Top-to-Bottom Choreography)

### Section 1: Hero 3D & Kamera Mengikuti Kursor (`Scroll 0% – 22%`)

1. **Visual Panggung 3D Hero:**
   - Tampilkan panggung 3D estetik bergaya *modern boutique floating showcase*: bingkai portal melengkung hangat, cahaya *volumetric/glow* lembut, partikel debu cahaya melayang, serta beberapa miniatur siluet 3D produk fashion (kaos, kemeja, jaket, sepatu dari template `.glb`) yang melayang lembut (*gentle float animation*).
   - Latar gradasi hangat-elegan (*warm cream / soft golden sky* atau *deep boutique obsidian dengan aksen warm gold* — buat konsisten dengan atmosfer butik).
2. **Interaksi Kamera Mengikuti Kursor (*Interactive Mouse-Parallax Camera*):**
   - Dengarkan event `pointermove` dan normalisasi koordinat kursor ke rentang `mouse.x ∈ [-1, 1]` dan `mouse.y ∈ [-1, 1]`.
   - Di setiap frame `requestAnimationFrame`, interpolasikan posisi & *lookAt* kamera secara halus menggunakan *exponential damping / lerp*:
     ```ts
     targetX = baseCamX + mouse.x * 0.85;
     targetY = baseCamY + mouse.y * 0.45;
     camera.position.x += (targetX - camera.position.x) * 0.05;
     camera.position.y += (targetY - camera.position.y) * 0.05;
     camera.lookAt(focusPoint);
     ```
   - Batasi sudut geser agar tetap nyaman dilihat (tidak bikin pusing), dan pada perangkat sentuh/mobile gunakan ayunan kamera *ambient breathing* otomatis sebagai fallback.
3. **Konten Overlay UI Hero:**
   - **Navbar transparan minimalis:** Logo platform, link navigasi (*Virty*, *Fitur*, *Coba Toko 3D*), dan tombol CTA cepat **"Masuk Toko 3D"**.
   - **Headline & Subheadline:** Judul besar tipografi modern tentang masa depan belanja & UMKM fashion berbasis Toko Virtual 3D + AI.
   - **Indikator Scroll:** Animasi halus *"Scroll ke bawah untuk kenalan dengan Virty ↓"*.

---

### Section 2: Perkenalan Maskot Burung Lucu — "Virty" (`Scroll 22% – 45%`)

Saat user men-scroll turun dari Hero, kamera 3D meluncur halus (*camera dolly & pan*) ke sisi panggung tempat **Virty** bertengger atau melayang menyambut pengunjung.

1. **Desain 3D Maskot "Virty" (Lucu & Memorable):**
   - Wujud **burung kecil bulat yang menggemaskan (*cute stylized chubby bird*)**:
     - Tubuh bulat lembut (warna cerah ramah, misal kombinasi biru langit/tosca lembut + perut krem + aksen jambul kecil di kepala).
     - Mata bulat besar berkilau (*glossy dark eyes* dengan titik *highlight* putih) + paruh mungil berwarna kuning/oranye hangat + pipi merona lembut (*blush*).
     - Sayap kecil di kiri-kanan dan ekor pendek yang bisa digerakkan, ditambah aksesori kecil khas fashion/butik (misal syal mungil atau *mini shopping tag/scarf* di leher).
2. **Animasi & Interaktivitas Virty:**
   - **Idle animation:** Melompat kecil / melayang lembut, sayap mengepak pelan, sesekali berkedip (*blink*).
   - **Eye/Head Tracking:** Kepala Virty menoleh halus mengikuti posisi kursor user!
   - **Click Reaction:** Jika user mengklik Virty, Virty melompat senang sambil mengepakkan sayap & menampilkan balon kata sapaan singkat (*"Halo! Aku Virty, siap bantu kelola & jelajah tokomu!"*).
3. **Overlay Narasi Perkenalan:**
   - Kartu/teks elegan di samping ruang pandang Virty:
     - **Judul:** *"Kenalan dengan Virty — Asisten Pintar Toko Virtualmu"*
     - **Deskripsi:** Menjelaskan peran Virty sebagai pemandu pengunjung saat menjelajah toko 3D sekaligus asisten AI cerdas bagi pemilik UMKM untuk mengelola produk, stok, peta toko, hingga membantu pelanggan menemukan pakaian favorit.

---

### Section 3: Penjelasan 3 Fitur Utama (`Scroll 45% – 78%`)

Saat user terus men-scroll, landing page menampilkan **3 sub-section fitur utama** secara berurutan (dengan sinkronisasi panggung 3D di latar belakang & panel visual interaktif):

#### Fitur 1 — Virtual Shop (Toko Virtual 3D Interaktif)
- **Penjelasan:** Pemilik UMKM cukup mengunggah foto pakaian biasa, sistem otomatis mengekstrak warna & motif kainnya ke dalam **10 template pakaian 3D (`.glb`)** dan langsung memajangnya di butik virtual 3D yang bisa dijelajahi pembeli dari browser.
- **Visual 3D Pendukung:** Panggung 3D menampilkan rotasi pameran mini dari beberapa template pakaian `.glb` (kaos, kemeja, jaket, rok, sepatu) yang berganti warna & motif secara halus sebagai demonstrasi visual.

#### Fitur 2 — Spasial Map (Terintegrasi dengan MapLibre GL JS & PostGIS)
- **Penjelasan:** Menjembatani dunia virtual dan lokasi nyata UMKM menggunakan **MapLibre GL JS**. Pengunjung bisa menjelajahi peta spasial 3D untuk mencari toko UMKM fashion di sekitar mereka, melihat informasi lokasi/jarak/kategori produk, lalu langsung masuk ke Toko Virtual 3D milik toko tersebut dari pin peta.
- **Visual / Komponen Interaktif:**
  - Tampilkan **preview kartu Peta Spasial interaktif** (tampilan kota 3D, *custom marker* toko fashion UMKM dengan popup nama toko, kategori unggulan, dan tautan ke simulasi).
  - Tidak memerlukan kunci API peta berbayar untuk merender kanvas peta dasar; geocoding alamat opsional memakai `NEXT_PUBLIC_MAPBOX_TOKEN` atau Nominatim gratis.

#### Fitur 3 — AI Calling Function (Asisten AI Terhubung Penuh ke Database Proyek)
- **Penjelasan:** Ditenagai oleh **AI Function Calling / Tool Use** (diwakili oleh Virty) yang tidak sekadar mengobrol, tetapi **terhubung langsung ke keseluruhan database proyek** untuk mengeksekusi aksi nyata secara aman:
  - **Membuat (*Create*):** Menambahkan produk baru, mencatat pesanan, membuat promo/kategori baru lewat perintah bahasa alami (contoh: *"Virty, tambahkan jaket denim warna navy harga Rp 249.000 stok 15"*).
  - **Mengubah (*Update*):** Memperbarui harga, stok, deskripsi, warna/status pajangan produk, atau data toko secara instan (contoh: *"Ubah harga semua kaos lengan pendek diskon 10%"* atau *"Update stok sepatu ukuran 42 jadi 8"*).
  - **Mencari Informasi (*Search / Query*):** Mencari produk berdasarkan warna/kategori/rentang harga, mengecek laporan penjualan, stok menipis, hingga menemukan lokasi toko di Spasial Map di seluruh tabel database proyek (contoh: *"Cari produk kemeja di bawah Rp 150.000 yang stoknya masih tersedia"*).
- **Visual / Simulasi Interaktif:**
  - Tampilkan **Mockup Live Chat Virty + Function Call Trace** yang animatif (menunjukkan prompt user → blok pemanggilan fungsi seperti `create_product(...)`, `update_inventory(...)`, `search_database(...)` → hasil respons real-time yang terstruktur).
  - Virty muncul melayang di dekat kartu ini dengan gestur *glowing/thinking* untuk menegaskan bahwa Virty adalah otak di balik AI Calling Function tersebut.

---

### Section 4: Animasi Teleportasi Masuk ke Toko Virtual 3D (`Scroll 78% – 95%`)

Ketika user men-scroll melewati bagian akhir Fitur 3 (atau menekan tombol **"Teleport ke Toko Virtual 3D"**):

1. **Tahap 1 — Kemunculan Portal & Pemandu Virty (`Scroll 78% – 85%`):**
   - Di tengah canvas 3D muncul **Portal Cahaya Berbingkai Butik (*Glowing Archway Portal*)** dengan pusaran partikel emas/biru lembut.
   - Virty terbang melesat ke tengah portal seolah mengajak pengunjung masuk, disertai teks transisi singkat: *"Bersiap memasuki Toko Virtual 3D..."*.
2. **Tahap 2 — Efek Warp / Teleportasi Sinematik (`Scroll 85% – 95%`):**
   - Kamera melakukan **dolly-in cepat menembus portal** (`camera.position.z` melesat maju).
   - **Dynamic FOV Warp:** `camera.fov` melebar dramatis dari `45°` → `92°` lalu kembali lembut ke `55°` saat mendarat di dalam toko.
   - **Speed-Lines & Particle Tunnel:** Partikel cahaya memanjang menjadi garis kecepatan (*starfield/warp streaks*) di sekeliling tepi layar.
   - **Luminous Flash Transition:** Kilatan cahaya hangat (*radial white-gold glow overlay*, opacity `0 → 1 → 0` selama ~0.6 detik) menutupi momen perpindahan *scene* dari dunia Landing Page ke *scene* **Toko Virtual 3D** secara mulus tanpa reload halaman!

---

### Section 5: Simulasi Toko Virtual 3D — 10 Jenis Pakaian Sudah Ter-Display (`Scroll 95% – 100%` / Full Interactive Mode)

Begitu kilatan teleport mereda, kamera mendarat mulus di titik masuk **Toko Virtual 3D** (`X = 0, Y = 1.65, Z = 4.6`) menghadap langsung ke **jendela kaca panorama besar dengan pemandangan alam yang indah** (danau, pepohonan, pegunungan, cahaya matahari hangat) — **sepenuhnya mengikuti arsitektur ruang, pencahayaan, dan 10 unit layout display di `virtual.md`**.

#### Syarat Wajib Khusus untuk Simulasi di Landing Page Ini:
1. **Pre-Populated Lengkap (10 Jenis Pakaian 3D Langsung Terpajang!):**
   - Begitu pengunjung masuk dari animasi teleport, **seluruh 10 unit rak/podium display sudah terisi koleksi contoh 3D** (minimal 2–3 variasi warna/motif per kategori, total 20–30 item 3D terpajang rapi) menggunakan ke-10 file template `.glb` dari `virtual.md`:
     1. **Unit 1 — Kaos Lengan Pendek** (misal: polos terracotta, hitam grafis, stripe biru-putih)
     2. **Unit 2 — Kaos Lengan Panjang** (misal: olive sage, krem minimalist, motif garis)
     3. **Unit 3 — Kemeja Lengan Pendek** (misal: motif batik modern, flanel kotak, putih linen)
     4. **Unit 4 — Kemeja Lengan Panjang** (misal: biru langit oxford, motif etnik/batik, navy polos)
     5. **Unit 5 — Jaket / Outer** (misal: denim indigo, jaket varsity hijau botol, bomber cokelat)
     6. **Unit 6 — Celana Panjang** (misal: chino khaki, hitam formal, denim biru)
     7. **Unit 7 — Rok Panjang** (misal: motif floral pastel, plisket krem, maroon polos)
     8. **Unit 8 — Rok Pendek** (misal: tartan/kotak-kotak, denim biru muda, hitam A-line)
     9. **Unit 9 — Celana Pendek** (misal: boardshort krem, olive cargo, navy kasual)
     10. **Unit 10 — Sepatu (Podium Tengah)** (misal: sneakers merah-putih, suede cokelat, biru-putih — dengan sol tetap natural lewat `mat_sole`)
   - Setiap variasi warna dan motif di-generate menggunakan pipeline material/tekstur yang sama seperti di `virtual.md` (`mat_fabric_primary` ter-clone per item + tekstur motif prosedural/canvas + serat kain).
2. **Mode Eksplorasi Penuh (Aktif Setelah Teleport Selesai):**
   - Begitu berada di dalam Simulasi Toko Virtual 3D, kunci scroll halaman (*scroll-lock*) dan aktifkan kontrol eksplorasi 3D penuh:
     - **Drag / Orbit Look** + **WASD / Panah / Klik Lantai** untuk berjalan keliling toko.
     - **Quick View Pills** untuk melompat ke tiap rak kategori (1–10) atau kembali ke sudut pandang *"Jendela Panorama"*.
     - **Klik Produk 3D di Rak:** Membuka detail produk (preview 3D berputar 360°, harga, ukuran, tombol keranjang).
     - **Tetap Sediakan Tombol "+ Coba Upload Produk Sendiri"** (sesuai `virtual.md`) agar pengunjung landing page bisa langsung mengetes fitur upload foto pakaian → ganti warna & motif → otomatis terpajang di rak!
     - **Virty Mini Companion (Opsional di pojok layar):** Ikon/widget kecil Virty yang bisa diklik untuk bertanya atau mencoba demo perintah *AI Calling Function* langsung di dalam toko (misal: *"Virty, tunjukkan rak jaket"* atau *"Cari pakaian warna biru"*).
3. **Tombol Keluar Simulasi (*Exit 3D Tour / Kembali ke Landing Page*):**
   - Sediakan tombol jelas di pojok atas layar (**"← Kembali ke Landing Page"**) yang memutar efek teleport balik singkat dan mengembalikan user ke mode scroll landing page dengan mulus.

---

## Struktur Modul Aktual & Checklist Kriteria Selesai (*Definition of Done*)

Implementasi landing page dan simulasi 3D tersebar rapi di `frontend/src/components/landing/` dan `frontend/src/store3d/`:

```text
frontend/
├── public/
│   ├── images/virty/                   # head.webp, head-gaze.webp, sapaan.webp
│   └── models/
│       ├── virty_mascot.glb            # Model 3D maskot burung Virty
│       └── templates/                  # 10 template pakaian .glb sesuai virtual.md
└── src/
    ├── app/
    │   ├── page.tsx                    # Halaman Landing Page 3D utama
    │   └── simulation/page.tsx         # Simulasi Toko Virtual 3D pre-populated
    ├── components/landing/             # Splash screen, Navbar kapsul kaca, Hero 3D, transisi awan & burung, VirtyGaze, showcase fitur, Footer ilustratif
    └── store3d/                        # BoutiqueRoom, DisplayRacks, VirtyMascot, catalog & engine butik 3D
```

### Checklist Kriteria Selesai:
- [x] **Splash Screen & Navbar Kaca:** Layar pembuka Royal Blue beranimasi, logo `virtualy.` dengan titik `#8FCDF3`, audio latar, tombol matahari/bulan tema, dan CTA **Masuk**.
- [x] **Hero 3D:** Tampil penuh dengan WebGL/Three.js dan kamera bergerak mulus mengikuti kursor (`pointermove` + damping).
- [x] **Section Virty & `VirtyGaze`:** Menampilkan maskot Virty putih-biru interaktif + peluncur chat melayang dengan mata yang mengikuti kursor.
- [x] **Section Fitur & Footer Ilustratif:** Menjelaskan lengkap **Alur**, **Etalase Virtual Shop & Peta Spasial**, **Fitting Room 3D**, **Pickup Pass**, **Virty AI**, FAQ, dan **Footer Ilustratif** dengan Virty di atap.
- [x] **Simulasi Toko Virtual 3D (`/simulation`):** Masuk ke ruangan sesuai `virtual.md` (menghadap jendela besar berpemandangan indah) dengan **seluruh 10 jenis pakaian 3D sudah ter-display rapi**, dapat dijelajahi (wajib *landscape* di mobile), diklik, dicoba di Ruang Coba, dan disertai panduan **Spotlight Tour**.
