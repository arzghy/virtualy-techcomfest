# Instruksi Pembuatan Fitting Room 3D & Live AR Virtual Try-On Kamera (Gratis & Best Practice)

> **Cara Pakai Dokumen Ini:**  
> Berikan file `fitting.md` ini (bersama `virtual.md`, `store.md`, `dashboard.md`, `landing.md`, dan `virty.md`) kepada AI Coding Agent. Dokumen ini mengatur pembuatan **Bilik Fitting Room 3D** di dalam Toko Virtual dan fitur **Live AR Camera Try-On** (seperti filter Instagram/TikTok khusus pakaian) menggunakan teknologi **100% gratis, open-source, dan berjalan langsung di browser**.

---

## 1. Pilihan Teknologi Best Practice & 100% Gratis

Agar fitur *Virtual Try-On* berjalan **real-time (30–60 FPS)**, **gratis tanpa biaya API/server GPU**, dan **aman privasinya** (video kamera tidak pernah dikirim ke server mana pun), gunakan stack berikut:

| Komponen | Library / Teknologi (100% Gratis) | Alasan Best Practice |
|---|---|---|
| **Body Pose & Landmark Tracking** | **`@mediapipe/tasks-vision`** (`PoseLandmarker` — Google, lisensi Apache 2.0) | Standar industri gratis terbaik untuk web; berjalan lokal via WebAssembly + akselerasi WebGL GPU, melacak **33 titik tubuh 3D** secara real-time (bahu, siku, pergelangan, pinggul, lutut, mata kaki, ujung kaki) sekaligus mendukung *segmentation mask*. |
| **AR 3D Clothing Overlay** | **Three.js** (sudah digunakan di proyek ini) | Langsung memakai **10 template `.glb` yang sama dari `virtual.md`** (beserta warna & motif hasil ekstraksi foto produk toko), tanpa perlu membangun aset ulang. |
| **Stabilisasi Gerakan (*Anti-Jitter*)** | **One-Euro Filter / EMA Smoothing** (pure TypeScript) | Menghaluskan fluktuasi koordinat landmark antar-frame agar pakaian menempel mulus di tubuh seperti filter TikTok/Instagram (tidak bergetar). |
| **Akses Kamera & Snapshot** | Browser Native **`navigator.mediaDevices.getUserMedia`** + HTML5 Canvas | Zero dependency, langsung mendukung kamera depan/belakang (desktop & mobile) serta simpan foto hasil try-on ke PNG. |

### Konfigurasi Wajib MediaPipe `PoseLandmarker`
```ts
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const vision = await FilesetResolver.forVisionTasks(
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
);

const poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
  baseOptions: {
    // Gunakan 'pose_landmarker_lite' untuk 60 FPS ringan di HP, atau 'pose_landmarker_full' untuk presisi lebih tinggi
    modelAssetPath:
      "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    delegate: "GPU",
  },
  runningMode: "VIDEO",
  numPoses: 1,
  minPoseDetectionConfidence: 0.5,
  minPosePresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
  outputSegmentationMasks: true, // Untuk efek body occlusion & blending tepi tubuh
});
```

---

## 2. Desain Bilik Fitting Room 3D di Dalam Toko Virtual (`store.md`)

1. **Penempatan & Arsitektur Bilik:**
   - Letakkan **Bilik Fitting Room 3D** di area depan-kanan toko (`X = +4.2, Z = +4.4`), berseberangan simetris dengan **Meja Kasir 3D** (`X = -3.8, Z = +4.4`) sehingga **tetap menjaga pandangan tengah ke jendela kaca panorama besar terbuka penuh**.
   - **Visual Bilik:** Partisi kayu oak melengkung + tirai kain krem elegan, papan penanda **"FITTING ROOM"**, bangku kecil & gantungan baju di dalam bilik, serta **Cermin Penuh (*Full-Length Mirror*)** dengan bingkai **LED Vanity Lighting** yang ikut menyala hangat saat **Dark Mode (Malam Hari)** sesuai `store.md`.
2. **2 Jalur Masuk ke Fitting Room:**
   - **Berjalan Langsung di Toko 3D (POV Orang Pertama):** Mendekati bilik Fitting Room (`jarak ≤ 2.2 m`) → muncul prompt **`[E] atau Klik untuk Masuk Fitting Room`** → animasi kamera meluncur masuk menghadap cermin besar → cermin berubah mulus menjadi layar **AR Mirror Webcam Live**.
   - **Tombol Cepat dari Rak Produk:** Pada kartu detail produk (saat mengklik pakaian di rak), sediakan tombol **"Coba di Fitting Room (AR)"** yang langsung membuka mode Cermin AR dengan pakaian tersebut sudah terpasang!

---

## 3. Cara Kerja Tracking & Pemasangan 10 Jenis Pakaian di Badan User

### A. Penyiapan Model `.glb` untuk Mode Try-On (Tanpa Hanger!)
- Saat memuat salah satu dari 10 template `.glb` (`virtual.md`) ke dalam scene AR Fitting Room:
  - **Otomatis sembunyikan mesh hanger/pengait** (misal mesh bernama `hanger` / `clip_hanger`) agar saat dipakai di tubuh user, yang tampil murni hanya pakaiannya saja!
  - Pastikan warna dominan (`primary_color_hex`) dan tekstur motif (`pattern_texture_url`) produk yang dipilih diterapkan persis seperti di rak toko.
  - Kamera `<video>` ditampilkan secara **horizontal mirror (`scaleX(-1)`)** layaknya cermin sungguhan, dan koordinat X landmark MediaPipe ikut di-mirror agar arah kanan-kiri konsisten.

### B. Pemetaan 33 Landmark MediaPipe untuk Setiap Kategori Pakaian

| Kelompok & Kategori (1–10) | Indeks Landmark MediaPipe | Cara Perhitungan Posisi, Skala & Rotasi |
|---|---|---|
| **Atasan:** Kaos Lengan Pendek/Panjang, Kemeja Lengan Pendek/Panjang, Jaket | Bahu Kiri (`11`), Bahu Kanan (`12`), Siku (`13`, `14`), Pergelangan (`15`, `16`), Pinggul (`23`, `24`) | **Posisi:** Titik tengah antara bahu (`11,12`) & pinggul (`23,24`).<br>**Lebar:** Jarak bahu `dist(11,12) × faktor_fit` (`~1.35–1.55`).<br>**Tinggi:** Jarak rata-rata bahu ke pinggul `× 1.15`.<br>**Rotasi Z (miring):** `atan2(y12 - y11, x12 - x11)`.<br>**Rotasi Y (serong 3D):** dihitung dari selisih kedalaman `z12 - z11` bahu agar baju ikut berputar saat user sedikit menyamping!<br>**Artikulasi Lengan (Opsional/Direkomendasikan):** Pisahkan sub-mesh/bone lengan kiri & kanan mengikuti sudut vektor `11→13→15` dan `12→14→16`. |
| **Bawahan:** Celana Panjang/Pendek, Rok Panjang/Pendek | Pinggul (`23`, `24`), Lutut (`25`, `26`), Pergelangan Kaki (`27`, `28`) | **Posisi:** Titik tengah pinggul (`23,24`) turun ke arah lutut/mata kaki.<br>**Lebar:** `dist(23,24) × faktor_fit`.<br>**Panjang:** `dist(pinggul, lutut)` untuk celana/rok pendek, atau `dist(pinggul, mata kaki)` untuk celana/rok panjang.<br>**Rotasi Z & Y:** Mengikuti kemiringan garis pinggul (`23,24`). |
| **Alas Kaki:** Sepatu (Kiri & Kanan) | Pergelangan Kaki (`27`, `28`), Tumit (`29`, `30`), Ujung Kaki (`31`, `32`) | Pisahkan mesh sepatu kiri & kanan: masing-masing menempel di titik tengah `tumit ↔ ujung kaki` dengan skala mengikuti `dist(29,31)` & `dist(30,32)` serta sudut arah kaki. |

### C. Peningkatan Realisme Visual (*Instagram/TikTok Filter Feel*)
1. **Smoothing Anti-Goyang (*One-Euro Filter*):** Terapkan filter peredam jitter pada posisi `(x, y, z)`, skala `(sx, sy)`, dan sudut rotasi `(rx, ry, rz)` setiap frame agar pakaian mengikuti gerakan tubuh secara responsif namun tidak gemetar.
2. **Auto-Lighting Match:** Ambil rata-rata kecerahan (*luminance*) dari frame `<video>` setiap ~500 ms untuk menyesuaikan intensitas `AmbientLight` & `DirectionalLight` di scene AR sehingga pencahayaan baju 3D menyatu dengan cahaya ruangan asli user (tidak terlihat seperti stiker terang menyala di ruang redup).
3. **Body/Hand Occlusion Halus (Menggunakan Segmentation Mask):** Jika tersedia `results.segmentationMasks`, manfaatkan mask siluet tubuh untuk menjaga tepi pakaian tetap rapi mengikuti kontur tubuh user.
4. **Panduan Jarak Otomatis (*Smart Pose Coaching*):**
   - Cek skor `visibility` landmark yang dibutuhkan oleh kategori yang sedang dicoba:
     - Coba **Atasan:** Jika bahu (`11,12`) belum terlihat → tampilkan hint lembut: *"Posisikan bahu & dada di tengah cermin."*
     - Coba **Bawahan / Sepatu:** Jika pinggul/lutut/kaki (`23..32`) belum masuk frame → tampilkan hint: *"Mundur 1–2 langkah atau arahkan kamera sedikit ke bawah agar bagian kaki terlihat."*

---

## 4. Fitur Antarmuka (UI) Cermin Fitting Room AR

1. **Mode Mix & Match (Pakai Beberapa Item Sekaligus!):**
   - User dapat mengaktifkan hingga **3 slot aktif bersamaan** di tubuhnya: **1 Atasan** + **1 Bawahan** + **1 Sepatu** — sehingga bisa langsung mencoba padu-padan outfit (misal *Kemeja + Celana Panjang + Sepatu*) dalam satu tampilan kamera!
2. **Sidebar / Carousel Ganti Pakaian Cepat:**
   - Tab **"Dari Keranjang Saya"** dan tab **"Semua Produk Toko Ini"** (terkelompok Atasan / Bawahan / Sepatu) agar user bebas ganti-ganti pakaian dalam 1 klik tanpa menutup kamera.
3. **Kontrol Penyesuaian Fit & Ukuran:**
   - Pilihan visual ukuran: **`S` / `M` / `L` / `XL` / `Oversized`** (mengubah faktor kelonggaran skala model 3D di tubuh secara halus).
   - Panel mini *"Sesuaikan Posisi"* (slider kecil untuk *Skala*, *Geser Vertikal*, *Geser Horizontal*) sebagai penyempurnaan manual bila postur/sudut kamera user berbeda-beda.
4. **Tombol Aksi Utama di Cermin Fitting Room:**
   - **Kamera / Jepret Foto Try-On:** Menggabungkan frame `<video>` (mirrored) + canvas Three.js 3D menjadi 1 gambar PNG yang bisa langsung di-preview dan diunduh (*"Simpan Foto Try-On"*).
   - **Ganti Kamera Depan/Belakang** (khusus perangkat HP).
   - **"+ Masukkan ke Keranjang":** Langsung menambahkan item yang sedang dicoba (dengan ukuran pilihan) ke Keranjang 3D user!
   - **"Keluar Fitting Room":** Mematikan seluruh *MediaStream* webcam secara bersih (`stream.getTracks().forEach(t => t.stop())` agar lampu kamera langsung mati!) dan mengembalikan user ke First-Person POV di dalam toko.
5. **Fallback Mode Tanpa Webcam (Upload Foto Sendiri):**
   - Jika user tidak memiliki webcam atau menolak izin kamera, tawarkan tombol **"Coba dengan Upload Foto Anda"** yang menjalankan `PoseLandmarker` yang sama dalam mode `runningMode: "IMAGE"` pada foto statis user → pakaian 3D tetap bisa dipasangkan dan disimpan sebagai gambar!

---

## 5. Privasi, Performa & Struktur Modul

- **Privasi 100% Client-Side:** Tampilkan keterangan singkat sebelum meminta izin kamera: *"Kamera diproses 100% langsung di perangkat Anda. Video tidak pernah direkam atau dikirim ke server."*
- **Manajemen Memori & Performa:**
  - Hentikan *render loop* interior toko 3D utama saat AR Mirror aktif penuh (agar GPU fokus 100% pada tracking MediaPipe + render baju AR pada 30–60 FPS), lalu lanjutkan kembali saat keluar Fitting Room.
  - Wajib `dispose()` texture/geometry sementara dan `track.stop()` webcam pada unmount/keluar halaman.

```text
src/
└── fitting/
    ├── FittingRoomBooth3D.ts     # Bilik Fitting Room 3D + cermin LED di dalam ruangan toko (store.md)
    ├── PoseTrackerMediaPipe.ts   # Inisialisasi @mediapipe/tasks-vision PoseLandmarker (VIDEO & IMAGE mode)
    ├── OneEuroFilter.ts          # Smoothing anti-jitter untuk koordinat landmark 3D & rotasi
    ├── GarmentAROverlay.ts       # Renderer Three.js overlay, sembunyikan hanger, pemetaan 10 kategori & Mix-Match
    ├── AutoLightingMatcher.ts    # Sampling kecerahan frame kamera -> penyesuaian pencahayaan baju 3D
    └── FittingRoomMirrorUI.ts    # UI Cermin AR: switcher pakaian, fit ukuran, snapshot PNG, & fallback upload foto
```

### Checklist Kriteria Selesai (*Definition of Done*):
- [ ] Terdapat **Bilik Fitting Room 3D** estetik (dengan cermin LED yang menyala saat Dark Mode) di dalam Toko Virtual 3D, dapat dimasuki dengan berjalan mendekat atau lewat tombol *"Coba di Fitting Room (AR)"* di kartu produk.
- [ ] Menggunakan **`@mediapipe/tasks-vision` (`PoseLandmarker`) + Three.js** yang **100% gratis** dan berjalan lokal di browser tanpa API berbayar.
- [ ] Kamera terbuka secara *mirrored* layaknya cermin, melacak tubuh secara real-time dengan *smoothing* anti-goyang, dan menempelkan model 3D pakaian (dengan **warna & motif asli produk**, tanpa hanger) sesuai kategori (atasan, bawahan, sepatu).
- [ ] Mendukung **Mix & Match** (Atasan + Bawahan + Sepatu bersamaan), ganti pakaian cepat, pilihan fit ukuran + slider fine-tune, panduan posisi tubuh otomatis, serta **Jepret & Simpan Foto Try-On (PNG)**.
- [ ] Tersedia tombol **"Masukkan ke Keranjang"** langsung dari Fitting Room, mode **fallback Upload Foto** bila tidak ada webcam, dan **mematikan stream webcam secara bersih** saat keluar dari Fitting Room.
