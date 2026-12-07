# Instruksi Pembuatan Landing Page 3D Interaktif (WebGL & Three.js) + Animasi Teleport ke Simulasi Toko Virtual 3D

> **Cara Pakai Dokumen Ini:**  
> Berikan file `landing.md` ini (bersama dengan file `virtual.md` di folder yang sama) kepada AI Coding Agent sebagai spesifikasi utama pembuatan Landing Page 3D. AI wajib membangun seluruh pengalaman *scrollytelling* 3D dari Hero hingga transisi teleportasi masuk ke **Simulasi Toko Virtual 3D** yang sudah terisi lengkap ke-10 jenis pakaian 3D.

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior Creative Technologist & WebGL/Three.js Engineer** (ahli Three.js, GLSL shaders/efek transisi, GSAP ScrollTrigger / smooth scrollytelling, Mapbox GL JS, dan UI/UX imersif).

Tugasmu adalah membangun **Landing Page 3D Interaktif berbasis WebGL & Three.js** yang menyatukan cerita visual, maskot 3D, showcase fitur, dan simulasi toko virtual yang dapat langsung dijelajahi:
1. **Hero Section 3D dengan Mouse-Parallax Camera:** Kamera 3D bergerak halus mengikuti posisi kursor user secara real-time.
2. **Section Perkenalan Maskot Burung 3D — "Virty":** Perkenalan maskot burung yang lucu, ekspresif, dan interaktif.
3. **Section Penjelasan 3 Fitur Inti:** **Virtual Shop**, **Spasial Map (Mapbox)**, dan **AI Calling Function** (AI yang bisa *Create, Update, Search* di keseluruhan database proyek).
4. **Animasi Teleportasi Berbasis Scroll:** Efek transisi portal/warp sinematik saat scroll mencapai bagian akhir.
5. **Simulasi Toko Virtual 3D Pre-Populated (Integrasi `virtual.md`):** Pengunjung langsung masuk ke ruangan Toko Virtual 3D menghadap jendela besar berpemandangan indah (sesuai `virtual.md`) dengan **seluruh 10 jenis pakaian 3D sudah otomatis ter-display** di masing-masing rak kategorinya.

---

## Arsitektur Teknis & Stack yang Direkomendasikan

- **3D WebGL Engine:** **Three.js** (atau React + `@react-three/fiber` + `@react-three/drei`) dengan satu `<canvas>` WebGL *full-screen fixed* untuk transisi mulus antar-section (menghindari kedipan/reload WebGL saat teleport).
- **Scroll Choreography:** **GSAP + ScrollTrigger** (opsional dipadukan **Lenis** untuk *smooth scrolling*) untuk mengontrol keyframe posisi kamera, rotasi objek, dan pemicu teleportasi berdasarkan progres scroll (`0%` → `100%`).
- **Spasial Map Preview:** **Mapbox GL JS** (`mapbox-gl`) dengan dukungan *3D buildings/pitch*, custom pin toko UMKM, serta *fallback* mode interaktif demo apabila token `VITE_MAPBOX_TOKEN` belum diisi di `.env`.
- **Aset 3D (`.glb`):**
  - 10 file template pakaian `.glb` dari `public/models/templates/` (mengacu pada spesifikasi `virtual.md`).
  - 1 model 3D maskot burung `public/models/virty_mascot.glb` (dapat di-generate via script prosedural `.glb` atau dibangun sebagai grup mesh Three.js terstruktur dengan animasi).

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

#### Fitur 2 — Spasial Map (Terintegrasi dengan Mapbox)
- **Penjelasan:** Menjembatani dunia virtual dan lokasi nyata UMKM menggunakan **Mapbox GL JS**. Pengunjung bisa menjelajahi peta spasial 3D untuk mencari toko UMKM fashion di sekitar mereka, melihat informasi lokasi/jarak/kategori produk, lalu langsung masuk ke Toko Virtual 3D milik toko tersebut dari pin peta.
- **Visual / Komponen Interaktif:**
  - Tampilkan **preview kartu Peta Spasial interaktif berbasis Mapbox GL JS** (*tilted 3D building view*, beberapa *custom marker* toko fashion UMKM dengan popup nama toko, kategori unggulan, dan tombol *"Kunjungi Toko 3D"*).
  - Sediakan konfigurasi `VITE_MAPBOX_TOKEN` di `.env.example`, dan pastikan komponen memiliki *graceful fallback* peta vektor/stylized interaktif jika token Mapbox belum dimasukkan saat pengujian lokal agar halaman tidak pernah *blank/error*.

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

## Struktur Proyek & Urutan Eksekusi AI

Pastikan integrasi antara `landing.md` dan `virtual.md` berjalan rapi dalam satu proyek terpadu:

```text
├── public/
│   └── models/
│       ├── virty_mascot.glb            # Model 3D maskot burung Virty (atau procedural builder)
│       └── templates/                  # 10 template pakaian .glb sesuai virtual.md
│           ├── 01_kaos_lengan_pendek.glb
│           ├── ...
│           └── 10_jaket.glb
└── src/
    ├── landing/
    │   ├── LandingExperience.ts        # Pengelola stage 3D Hero, Virty, Fitur & ScrollTrigger
    │   ├── MouseParallaxCamera.ts      # Controller kamera halus mengikuti kursor (lerp + batas sudut)
    │   ├── VirtyMascot.ts              # Mesh/loader Virty + idle, eye-tracking kursor, & animasi terbang
    │   ├── TeleportTransition.ts       # Portal cahaya, FOV warp, speed-lines, & flash transisi scene
    │   ├── FeatureMapboxCard.ts        # Komponen Spasial Map berbasis Mapbox GL JS (+ fallback demo)
    │   └── FeatureAICallingDemo.ts     # Demo visual interaktif AI Calling Function (Create/Update/Search)
    ├── store3d/                        # Modul Toko Virtual 3D mengacu pada virtual.md
    │   ├── BoutiqueRoom.ts             # Ruangan butik + jendela besar berpemandangan indah
    │   ├── DisplayRacks.ts             # 10 unit rak/podium display
    │   ├── GarmentLoader.ts            # Loader 10 .glb + cloning warna/motif
    │   └── DemoCollectionSeeder.ts     # Auto-populate 10 jenis pakaian 3D saat masuk simulasi
    └── App.ts                          # Orkestrasi transisi mulus Landing <-> Simulasi Toko Virtual 3D
```

### Checklist Kriteria Selesai (*Definition of Done*):
- [ ] **Hero 3D** tampil penuh dengan WebGL/Three.js dan kamera bergerak mulus mengikuti kursor (`pointermove` + damping).
- [ ] **Section Virty** menampilkan maskot burung 3D yang lucu, beranimasi, menatap kursor, dan memperkenalkan dirinya.
- [ ] **Section Fitur** menjelaskan lengkap **Virtual Shop**, **Spasial Map (Mapbox GL JS)**, dan **AI Calling Function (Create, Update, Search di keseluruhan database)** lengkap dengan visual interaktif.
- [ ] **Animasi Teleport** terpicu mulus saat scroll sampai akhir (atau klik tombol Teleport) dengan portal, FOV warp, partikel kecepatan, dan transisi cahaya tanpa reload halaman.
- [ ] **Simulasi Toko Virtual 3D** mendarat di ruangan sesuai `virtual.md` (menghadap jendela besar berpemandangan indah) dengan **seluruh 10 jenis pakaian 3D sudah ter-display rapi di raknya**, dapat dijelajahi, diklik, dan memiliki tombol kembali ke Landing Page.
- [ ] Performa tetap responsif (optimasi *draw calls*, *disposal* memori aman, dan tampilan adaptif untuk layar desktop maupun mobile).
