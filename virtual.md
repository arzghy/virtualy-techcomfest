# Instruksi Pembuatan Sistem Template 3D Pakaian (`.glb`) & Toko Virtual 3D UMKM Fashion

> **Cara Pakai Dokumen Ini:**  
> Berikan file `virtual.md` ini kepada AI Coding Agent sebagai instruksi utama (*master prompt & technical specification*). AI wajib mengeksekusi seluruh tahapan di bawah ini secara lengkap hingga menghasilkan **10 file template `.glb`** dan **aplikasi web Toko Virtual 3D interaktif** yang siap dijalankan.

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior 3D Web Graphics Engineer & Technical Artist** (ahli Three.js / WebGL, glTF 2.0 `.glb` generation, dan Image-to-Texture processing).

Tugasmu adalah membangun sistem **Toko Virtual 3D Fashion UMKM** end-to-end dengan kemampuan utama:
1. **Men-generate 10 file template objek 3D pakaian/alas kaki berformat `.glb`** yang sudah memiliki *UV Mapping* rapi dan pemisahan *material slot* standar agar warna serta motifnya dapat berubah secara dinamis.
2. **Membangun ruangan Toko Virtual 3D estetik** yang menghadap ke **jendela kaca panorama besar (*floor-to-ceiling window*)** dengan pemandangan luar ruangan yang indah dan pencahayaan matahari alami.
3. **Menyusun layout display toko untuk ke-10 jenis pakaian** secara proporsional tanpa menghalangi pemandangan jendela besar.
4. **Membangun fitur Upload Foto Produk Otomatis ke 3D:** Saat penjual (user) menambahkan produk baru dan mengunggah foto pakaian, sistem otomatis mengekstrak **warna dominan** dan **motif/tekstur kain** dari foto tersebut, menerapkannya ke template `.glb` yang sesuai, lalu **langsung memajang objek 3D tersebut pada rak kategorinya di dalam Toko Virtual 3D**.

---

## 1. Spesifikasi 10 Template Objek 3D (`.glb`)

Buat script generator otomatis (menggunakan Python seperti `trimesh` / `numpy` / `pygltflib`, Node.js `@gltf-transform/core`, atau Blender Python `bpy` headless bila tersedia di sistem) untuk menghasilkan **10 file `.glb` biner glTF 2.0 yang valid** di dalam folder `public/models/templates/`:

| No | ID Kategori | Nama File `.glb` | Bentuk & Siluet Geometri 3D | Pose Display | Titik Pivot / Origin `(0,0,0)` |
|---:|---|---|---|---|---|
| 1 | `kaos_pendek` | `01_kaos_lengan_pendek.glb` | Kaos *crew-neck* lengan pendek dengan siluet bahu, badan, lengan pendek, rib kerah bulat, serta pengait hanger | Tergantung di hanger | Ujung atas kail hanger |
| 2 | `kaos_panjang` | `02_kaos_lengan_panjang.glb` | Kaos *crew-neck* lengan panjang hingga pergelangan tangan + manset tipis & hanger | Tergantung di hanger | Ujung atas kail hanger |
| 3 | `celana_panjang` | `03_celana_panjang.glb` | Celana panjang lurus (*chino/trousers*) dengan ban pinggang, dua pipa kaki penuh, & *clip hanger* | Tergantung di *clip hanger* | Ujung atas kail hanger |
| 4 | `celana_pendek` | `04_celana_pendek.glb` | Celana pendek kasual selutut dengan ban pinggang, dua pipa celana pendek, & *clip hanger* | Tergantung di *clip hanger* | Ujung atas kail hanger |
| 5 | `sepatu` | `05_sepatu.glb` | Sepasang sepatu kasual/*sneakers* (kiri & kanan berdampingan) terdiri dari *upper*, sol karet, dan tali | Berdiri di atas rak/podium | Tengah bawah telapak sol |
| 6 | `rok_panjang` | `06_rok_panjang.glb` | Rok panjang (*maxi / A-line*) melebar lembut ke bawah dengan siluet lipatan vertikal halus & *clip hanger* | Tergantung di *clip hanger* | Ujung atas kail hanger |
| 7 | `rok_pendek` | `07_rok_pendek.glb` | Rok pendek (*mini / knee-length A-line*) dengan lipatan *pleats* ringan, ban pinggang, & *clip hanger* | Tergantung di *clip hanger* | Ujung atas kail hanger |
| 8 | `kemeja_pendek` | `08_kemeja_lengan_pendek.glb` | Kemeja lengan pendek dengan kerah lipat (*collar*), plaket kancing depan tengah, saku dada, & hanger | Tergantung di hanger | Ujung atas kail hanger |
| 9 | `kemeja_panjang` | `09_kemeja_lengan_panjang.glb` | Kemeja lengan panjang dengan kerah lipat, plaket kancing depan, manset kancing pergelangan, & hanger | Tergantung di hanger | Ujung atas kail hanger |
| 10 | `jaket` | `10_jaket.glb` | Jaket/*outer* lebih tebal dengan kerah tegak/*hood* ringan, garis resleting tengah, rib pinggang & lengan, & hanger | Tergantung di hanger | Ujung atas kail hanger |

### Aturan Teknis Wajib pada Semua File `.glb`:
1. **Penamaan Material Slot (`material.name`) Harus Konsisten:**
   - `mat_fabric_primary` *(WAJIB ADA)*: Material kain utama (atau bagian *upper* pada sepatu). Bagian ini yang akan diubah warna & teksturnya mengikuti foto produk yang di-upload user. Warna dasar default pada file `.glb` harus **putih bersih (`#FFFFFF`)** agar warna/tekstur hasil perkalian shader tampil 100% akurat tanpa tercampur warna bawaan.
   - `mat_fabric_secondary` *(Opsional per item)*: Aksen kain seperti rib kerah, manset, ban pinggang, atau lidah sepatu (otomatis diberi warna dominan atau turunan sedikit lebih gelap dari warna utama).
   - `mat_hardware`: Bagian non-kain yang **TIDAK boleh tertimpa motif kain**, yaitu hanger kayu/logam, kancing kemeja, resleting jaket, dan klip gantungan.
   - `mat_sole` & `mat_laces` *(Khusus `05_sepatu.glb`)*: Sol bawah sepatu tetap berwarna karet natural/putih tulang (`#F4F1EA`) dan tali sepatu netral agar sepatu tetap terlihat realistis ketika bagian `mat_fabric_primary` (*upper*) diberi warna dan motif dari foto user.
2. **Standar UV Mapping (`TEXCOORD_0`):**
   - Semua *vertex* pada `mat_fabric_primary` wajib memiliki koordinat UV `[0..1]` yang ter-*unwrap* rapi secara planar/silindris tegak lurus: sumbu `V` sejajar arah atas–bawah pakaian dan sumbu `U` sejajar kiri–kanan tanpa miring atau tertarik ekstrem.
   - Dengan UV lurus dan proporsional ini, motif garis, kotak-kotak, batik, maupun floral dari foto user akan jatuh natural mengikuti bentuk pakaian.
3. **Detail Permukaan & Skala:**
   - Gunakan skala dunia nyata (`1 unit = 1 meter`), semua objek menghadap ke sumbu `+Z`.
   - Berikan bentuk halus (*smooth normals* + lekukan anatomi bahu/dada/lipatan kain ringan, bukan sekadar kotak kaku) dengan jumlah poligon ringan (**2.000 – 10.000 triangles per model**) agar puluhan produk dapat tampil bersamaan dengan lancar (60 FPS).
   - Tambahkan *procedural fabric normal map / roughness map* (`roughness: 0.82`, `metalness: 0.02`) saat rendering agar permukaan terlihat seperti serat kain asli, bukan plastik mengilap.

---

## 2. Desain Ruangan Toko Virtual 3D & Jendela Besar Berpemandangan Indah

Bangun interior butik modern bergaya **Warm Minimalist Scandi-Boutique** berukuran **Lebar 14 m (`X: -7` s/d `+7`) × Kedalaman 11 m (`Z: -5.5` s/d `+5.5`) × Tinggi 4.2 m (`Y: 0` s/d `4.2`)**:

1. **Arah Pandang Utama & Jendela Kaca Panorama Besar (`Z = -5.5`):**
   - Posisi awal kamera pengunjung berada di area pintu masuk (`X = 0, Y = 1.65, Z = 4.6`) menghadap lurus ke arah `-Z`.
   - Seluruh dinding belakang (`Z = -5.5`) didominasi oleh **Jendela Kaca Panorama Raksasa (*floor-to-ceiling window*)** selebar **11 meter × tinggi 3.6 meter** dengan bingkai ramping (*slim matte-black / warm oak mullions*) yang membingkai pemandangan luar bagaikan lukisan hidup.
2. **Pemandangan Indah di Luar Jendela (*Scenic Outdoor Vista*):**
   - Buat lanskap 3D berlapis (*multi-layered 3D vista*) di luar jendela (`Z < -6`):
     - **Foreground luar:** Teras kayu/batu tipis di balik kaca dengan tanaman pot hijau dan pagar kaca rendah.
     - **Midground:** Danau/teluk tenang yang memantulkan cahaya langit serta pepohonan hijau rindang di tepiannya.
     - **Background:** Gugusan perbukitan & pegunungan berlapis dengan efek kabut atmosfer lembut (*atmospheric perspective*), langit cerah *golden-morning* dengan gradasi hangat, matahari lembut, serta awan tipis yang bergerak perlahan.
3. **Interior & Pencahayaan Natural:**
   - **Lantai:** Kayu oak terang hangat dengan sedikit pantulan halus + karpet *woven* minimalis di area tengah toko.
   - **Dinding & Plafon:** Dinding warna *warm ivory* (`#F6F3EC`), plafon dengan rel lampu sorot (*track spotlights*) hitam *matte*, tanaman *monstera/olive tree* di sudut ruang, serta meja kasir minimalis di dekat area depan samping.
   - **Pencahayaan:** `DirectionalLight` matahari hangat yang menembus jendela besar sehingga membentuk siluet cahaya & bayangan halus bingkai jendela di lantai toko, dipadukan `HemisphereLight` lembut dan `SpotLight` hangat ke arah setiap rak display agar warna pakaian tampak jernih dan hidup.

---

## 3. Layout Display untuk 10 Jenis Pakaian

Tata letak **wajib menjaga jalur pandang tengah ke arah jendela besar tetap terbuka** (rak tinggi hanya di sepanjang dinding kiri & kanan; area tengah hanya boleh menggunakan *island display* rendah maksimal tinggi `1.15 m`).

Sediakan **10 Unit Display Khusus** (masing-masing memiliki papan label kategori kecil yang elegan dan **6–8 slot posisi produk**):

```text
          [ PEMANDANGAN ALAM INDAH: DANAU, PEPOPOHONAN & PEGUNUNGAN ]
     ==================== JENDELA KACA PANORAMA BESAR (Z = -5.5) ====================
     |                                                                              |
     |  [Unit 4]                                                        [Unit 5]    |
     |  Kemeja Lengan                                                   Jaket /     |
     |  Panjang (Dinding Kiri)                                 Outer (Dinding Kanan)|
     |                                                                              |
     |  [Unit 3]              [Unit 9 - Island Rendah]                  [Unit 6]    |
     |  Kemeja Lengan          Celana Pendek (Tinggi <1.1m)             Celana      |
     |  Pendek                                                          Panjang     |
     |                                                                              |
     |  [Unit 2]              [Unit 10 - Podium Rendah]                 [Unit 7]    |
     |  Kaos Lengan            Display Sepatu Berundak                  Rok         |
     |  Panjang                (Menghadap Jendela & Masuk)              Panjang     |
     |                                                                              |
     |  [Unit 1]                                                        [Unit 8]    |
     |  Kaos Lengan                                                     Rok         |
     |  Pendek                                                          Pendek      |
     |                                                                              |
     ========================= AREA MASUK KAMERA AWAL (Z = +4.6) ====================
```

### Detail Penempatan 10 Unit Display:
1. **Dinding Kiri (`X = -6.1`, menghadap ke `+X` / tengah ruangan):**
   - **Unit 1 (`Z = +3.2`) — Rak Gantung Kaos Lengan Pendek**
   - **Unit 2 (`Z = +1.1`) — Rak Gantung Kaos Lengan Panjang**
   - **Unit 3 (`Z = -1.1`) — Rak Gantung Kemeja Lengan Pendek**
   - **Unit 4 (`Z = -3.2`) — Rak Gantung Kemeja Lengan Panjang**
2. **Dinding Kanan (`X = +6.1`, menghadap ke `-X` / tengah ruangan):**
   - **Unit 5 (`Z = -3.2`) — Rak Gantung Jaket (Outer)** *(jarak antar slot sedikit lebih lega)*
   - **Unit 6 (`Z = -1.1`) — Rak Gantung Celana Panjang**
   - **Unit 7 (`Z = +1.1`) — Rak Gantung Rok Panjang**
   - **Unit 8 (`Z = +3.2`) — Rak Gantung Rok Pendek**
3. **Area Tengah Rendah (*Low-Profile Center Islands*, tinggi `≤ 1.1 m` agar jendela panorama tetap terlihat penuh):**
   - **Unit 9 (`X = -1.8, Z = -0.8`) — Rak Island Rendah Celana Pendek**
   - **Unit 10 (`X = +1.8, Z = -0.8`) — Meja Podium Berundak Sepatu** (menampilkan pasang-pasang `05_sepatu.glb` di atas alas kayu & akrilik).

> **Aturan Slot Dinamis:** Setiap unit display memiliki daftar koordinat `slots[]` (minimal 6–8 slot per rak). Ketika produk baru ditambahkan ke suatu kategori, objek 3D produk otomatis menempati slot kosong berikutnya pada rak kategori tersebut. Jika seluruh slot awal terisi, sistem otomatis merapatkan spasi antar-hanger pada pipa rak sehingga tetap muat dan rapi.

---

## 4. Pipeline Otomatis: Upload Foto Produk → Warna & Motif 3D → Tampil di Toko

Implementasikan modul pemrosesan gambar di sisi aplikasi (menggunakan HTML5 Canvas / WebGL tanpa ketergantungan API berbayar) setiap kali user mengunggah foto produk pakaian:

### Langkah A — Pembersihan Latar Belakang (*Auto Background Isolation*)
1. Deteksi warna latar dari keempat sudut & tepi foto (*corner flood-fill / chroma-distance background removal*), atau dukung PNG transparan secara langsung.
2. Isolasi piksel area pakaian saja supaya warna tembok/lantai pada foto tidak ikut terambil.

### Langkah B — Ekstraksi Warna Dominan & Aksen
1. Lakukan sampling piksel pada area pakaian (abaikan piksel transparan, bayangan ekstrem sangat gelap, dan *highlight* pantulan putih murni).
2. Gunakan pengelompokan warna (*K-Means / quantized color histogram*) untuk memperoleh:
   - `primaryColor` (HEX) → warna dominan pakaian.
   - `secondaryColor` (HEX) → warna aksen/pendamping (atau variasi `15%` lebih gelap dari `primaryColor` bila pakaian 1 warna).

### Langkah C — Ekstraksi Motif / Tekstur Kain & Pemetaan ke `.glb`
Sediakan deteksi otomatis sekaligus opsi pilihan mode bagi user saat upload:
1. **Mode Otomatis (*Smart Auto-Detect*):** Hitung variansi warna & kepadatan pola pada area tengah kain (*center crop* `45% × 45%` dari bounding box pakaian):
   - **Jika Terdeteksi Polos (variansi rendah):** Set `mat_fabric_primary.color` ke `primaryColor`, gunakan tekstur kain mikro (*procedural fabric weave normal/bump map*) agar serat dan lipatan pakaian terlihat nyata.
   - **Jika Terdeteksi Bermotif (batik, garis, kotak-kotak, floral, abstrak):** Ambil potongan area tengah kain (*pattern patch* `512×512 px`), bangun `THREE.CanvasTexture` dengan `MirroredRepeatWrapping` (`repeat` dapat diatur dengan slider skala motif, default `2×2` atau `3×3`), set `colorSpace = THREE.SRGBColorSpace`, dan pasang sebagai `mat_fabric_primary.map` (dengan `mat_fabric_primary.color = 0xffffff`), tetap mempertahankan `normalMap` serat kain bawaan!
2. **Mode Full Foto / Sablon Depan (*Front Graphic Projection*):** Bagi kaos/jaket bergambar sablon di dada, petakan foto pakaian (tanpa background) ke area depan UV dengan warna dasar sekitarnya diisi oleh `primaryColor` agar bagian samping, lengan, dan punggung menyatu mulus tanpa batas kasar.

### Langkah D — Auto-Spawn ke Rak Toko Virtual 3D
1. Begitu user menekan tombol **"Simpan & Pajang di Toko 3D"**:
   - Ambil template `.glb` sesuai kategori pilihan user (1 dari 10 template) dari cache loader.
   - Lakukan *deep clone* geometri/scene serta **clone instance material `mat_fabric_primary` dan `mat_fabric_secondary`** (agar perubahan warna/motif produk baru tidak mengubah produk lain yang memakai template `.glb` yang sama).
   - Terapkan warna dan tekstur hasil ekstraksi foto.
   - Tempatkan objek 3D tepat di koordinat slot berikutnya pada rak kategori yang sesuai (Unit 1–10) dengan animasi muncul halus (*scale pop-in*).
   - Gerakkan kamera secara halus (*smooth camera fly-to*) menghadap rak tersebut selama beberapa detik agar user langsung melihat produk barunya sudah terpajang di toko virtual!
   - Simpan data produk (beserta warna & data URL tekstur hasil ekstraksi di `localStorage` / `IndexedDB`) sehingga seluruh pajangan tetap tersimpan ketika halaman dimuat ulang.

---

## 5. Fitur UI & Navigasi Pengunjung yang Wajib Ada

1. **Kontrol Jelajah Toko Virtual 3D:**
   - Drag mouse / sentuh layar untuk melihat sekeliling + scroll untuk zoom, serta dukungan tombol `W A S D` / tombol panah atau klik titik lantai/rak untuk berpindah posisi di dalam toko.
   - Bar navigasi cepat (*Quick View Pills*): tombol **"Tampilan Utama & Jendela"**, ditambah tombol pintas ke masing-masing zona/kategori rak agar mudah dijelajahi di laptop maupun HP.
2. **Modal / Panel "+ Tambah Produk" dengan Live 3D Preview:**
   - Input: **Nama Produk**, **Kategori (dropdown 10 jenis pakaian)**, **Harga (Rp)**, **Stok/Ukuran**, **Upload Foto Pakaian**, serta **Mode Motif** (*Otomatis / Polos / Motif Kain Berulang / Sablon Depan* + slider *Skala Motif*).
   - Tampilkan **Preview 3D Kecil secara Live** di dalam form begitu foto selesai dipilih, sehingga user bisa melihat hasil warna & motif pada model 3D sebelum menekan tombol **"Pajang di Toko Virtual"**.
3. **Interaksi Klik Produk di Rak (3D Raycasting):**
   - Saat kursor diarahkan (*hover*) ke pakaian di rak: tampilkan efek *highlight* halus beserta label melayang berisi nama & harga.
   - Saat pakaian di rak **diklik**: buka kartu detail produk yang menampilkan tampilan dekat 3D yang bisa diputar 360°, foto asli yang di-upload user, swatch warna yang terekstrak, kategori, harga, tombol **"Tambah ke Keranjang"**, dan tombol **"Hapus dari Rak"**.
4. **Tombol Demo Cepat:**
   - Sediakan tombol **"Muat Contoh Koleksi (10 Kategori)"** agar toko bisa langsung terisi contoh pakaian berwarna & bermotif di ke-10 rak untuk pengujian instan, serta tombol **"Kosongkan Toko"**.

---

## 6. Struktur Proyek & Langkah Eksekusi Berurutan untuk AI

Kerjakan secara berurutan tanpa melewati satu pun tahap:

1. **Inisialisasi Proyek Web 3D** (Vite + Three.js atau React + `@react-three/fiber` + `@react-three/drei`, gunakan struktur modular yang bersih):
   ```text
   ├── scripts/
   │   └── generate_glb_templates.py   # (atau .mjs) Generator otomatis 10 file .glb
   ├── public/
   │   └── models/
   │       └── templates/
   │           ├── 01_kaos_lengan_pendek.glb
   │           ├── 02_kaos_lengan_panjang.glb
   │           ├── 03_celana_panjang.glb
   │           ├── 04_celana_pendek.glb
   │           ├── 05_sepatu.glb
   │           ├── 06_rok_panjang.glb
   │           ├── 07_rok_pendek.glb
   │           ├── 08_kemeja_lengan_pendek.glb
   │           ├── 09_kemeja_lengan_panjang.glb
   │           └── 10_jaket.glb
   └── src/
       ├── store3d/
       │   ├── BoutiqueRoom.ts         # Arsitektur toko, jendela panorama besar, pencahayaan
       │   ├── ScenicWindowView.ts     # Pemandangan alam berlapis di luar jendela besar
       │   ├── DisplayRacks.ts         # 10 unit rak/podium + manajemen slot koordinat produk
       │   └── GarmentLoader.ts        # Loader .glb, cloning, dan aplikasi warna/motif ke mesh
       ├── utils/
       │   └── imageColorPattern.ts    # Isolasi background + ekstraksi warna dominan & tekstur motif
       └── ui/
           ├── AddProductModal.ts      # Form upload foto + Live 3D preview sebelum dipajang
           └── ProductDetailDrawer.ts  # Popup klik produk di rak + keranjang belanja
   ```
2. **Jalankan Script Generator `.glb` Terlebih Dahulu:** Pastikan ke-10 file `.glb` benar-benar terbuat di `public/models/templates/`, tidak korup, memiliki `TEXCOORD_0` (UV) valid, dan memiliki material bernama `mat_fabric_primary`.
3. **Bangun Toko Virtual 3D + Jendela Besar + Pemandangan + 10 Rak Display:** Pastikan saat toko pertama kali dibuka kamera langsung menampilkan interior toko yang hangat menghadap jendela besar berpemandangan indah dengan 10 rak kategori yang tertata rapi.
4. **Hubungkan Alur Upload Foto → Ekstraksi Warna & Motif → Spawn 3D di Rak:** Uji coba dengan mengunggah gambar pakaian polos dan pakaian bermotif pada beberapa kategori berbeda untuk memastikan objek `.glb` tampil di slot rak yang benar dengan warna & motif yang sesuai.
5. **Verifikasi Akhir:** Jalankan build & dev server, pastikan tidak ada *error* di console, performa lancar, dan seluruh 10 template pakaian dapat dipajang serta diklik di dalam toko virtual.
