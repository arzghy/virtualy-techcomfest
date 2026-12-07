# Instruksi Pembuatan Virty — AI Assistant (Function Calling Database + Voice STT ElevenLabs)

> **Cara Pakai Dokumen Ini:**  
> Berikan file `virty.md` ini (bersama `virtual.md`, `landing.md`, dan `dashboard.md`) kepada AI Coding Agent sebagai spesifikasi pembuatan **Virty AI Assistant**. AI wajib membangun asisten cerdas yang dapat digunakan lewat **ketikan (text chat)** maupun **suara/mic (Speech-to-Text menggunakan ElevenLabs)** serta memiliki kemampuan **AI Function Calling** terhubung langsung ke keseluruhan database proyek dengan kontrol hak akses (*role-based access*).

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior AI Agent Engineer & Fullstack Developer** (ahli LLM Function Calling / Tool Use, keamanan RBAC backend, integrasi Audio/Speech-to-Text ElevenLabs, dan sinkronisasi UI real-time dengan Mapbox & Three.js).

Tugasmu adalah membangun fitur **Virty AI Assistant** yang dapat diakses dari **Dashboard Peta Mapbox** maupun dari dalam **Toko Virtual 3D**:
1. **Input Dual-Mode (Ketikan + Suara Mic ElevenLabs):** User dapat mengetik pesan (plus opsional melampirkan foto produk) atau berbicara langsung lewat tombol mikrofon yang ditranskripsikan ke teks menggunakan **ElevenLabs Speech-to-Text API (`scribe_v3`)**.
2. **Pencarian Menyeluruh Database (Untuk SEMUA User):** Seluruh user yang login (pembeli, pengunjung, maupun pemilik toko) dapat meminta Virty mencari informasi apa pun di seluruh database proyek — produk, harga, diskon, ukuran, warna, stok, toko terdekat (data spasial), rating, review, hingga statistik ringkas proyek.
3. **Manajemen Produk Otomatis (Khusus User Pembuat Toko):** User yang memiliki toko dapat menyuruh Virty lewat teks atau suara untuk **menambah (*Create*), mengedit/mengubah (*Update*), dan menghapus produk** pada **tokonya sendiri**, sekaligus **otomatis menyinkronkan tampilan 3D (`.glb`)** di Toko Virtual 3D milik toko tersebut!

---

## 1. Integrasi Mikrofon — Speech-to-Text (STT) Menggunakan ElevenLabs

### Alur Kerja Audio (Browser → Backend Proxy → ElevenLabs → Virty Chat)
> **Aturan Keamanan Wajib:** `ELEVENLABS_API_KEY` **TIDAK BOLEH** disimpan atau dipanggil langsung dari frontend/browser. Semua permintaan transkripsi wajib melewati endpoint backend `/api/virty/stt`.

1. **Perekaman Audio di Frontend (`VoiceRecorder.ts`):**
   - Sediakan tombol **Mic** di sebelah kolom input chat Virty (mendukung mode *klik untuk mulai rekam → klik lagi untuk berhenti & kirim*, serta animasi *audio waveform* + animasi maskot Virty sedang mendengarkan).
   - Gunakan Web API `navigator.mediaDevices.getUserMedia({ audio: true })` + `MediaRecorder` (format `audio/webm;codecs=opus` atau fallback `audio/mp4`).
   - Tangani *edge case* dengan ramah: izin mikrofon ditolak, perangkat tidak punya mic, atau durasi rekaman terlalu singkat (< 0.5 detik).
2. **Transkripsi di Backend (`POST /api/virty/stt`):**
   - Terima file audio (`multipart/form-data`) dari frontend.
   - Kirim ke **ElevenLabs Speech-to-Text API**:
     - **Endpoint REST:** `POST https://api.elevenlabs.io/v1/speech-to-text` (atau via official SDK `@elevenlabs/elevenlabs-js` → `client.speechToText.convert(...)`).
     - **Header:** `xi-api-key: process.env.ELEVENLABS_API_KEY`.
     - **Parameter Rekomendasi:**
       - `model_id`: `"scribe_v3"` *(gunakan `"scribe_v2"` hanya jika diperlukan sebagai fallback; jangan gunakan `scribe_v1` karena sudah tidak aktif/retired)*.
       - `language_code`: `"ind"` *(atau kosongkan/`undefined` agar otomatis mendeteksi bahasa Indonesia yang bercampur istilah bahasa Inggris seperti "discount", "sneakers", "oversized")*.
       - `keyterms`: Daftar istilah domain proyek seperti `["Virty", "kaos lengan pendek", "kaos lengan panjang", "celana panjang", "celana pendek", "rok panjang", "rok pendek", "kemeja lengan pendek", "kemeja lengan panjang", "jaket", "sepatu", "Mapbox"]` agar akurasi transkripsi nama kategori & fitur maksimal.
3. **Integrasi Hasil Transkrip ke Chat:**
   - Kembalikan `{ text: transcript }` ke frontend.
   - Tampilkan teks hasil transkrip sebagai pesan user di chat dan **langsung teruskan ke endpoint AI Function Calling** (`POST /api/virty/chat`) — sediakan pula opsi toggle *"Kirim otomatis setelah selesai bicara"* (default aktif) atau *"Edit teks dulu sebelum kirim"*.

---

## 2. Arsitektur Keamanan & Hak Akses (*Role-Based Function Calling*)

Validasi izin **WAJIB dilakukan di sisi backend (handler fungsi)** berdasarkan `currentUser.id` dari sesi/JWT yang terverifikasi — **jangan pernah hanya mengandalkan instruksi prompt LLM!**

| Peran User | Tool READ / SEARCH (Seluruh Database Proyek) | Tool CREATE / UPDATE / DELETE Produk & Toko |
|---|---|---|
| **Semua User (Pembeli / Belum Punya Toko)** | **Diizinkan Penuh** (cari semua produk, toko, lokasi spasial, rating, review, ringkasan data) | **Ditolak di Backend** — hanya boleh membaca; Virty mengarahkan user untuk membuat toko terlebih dahulu di Dashboard |
| **Pemilik Toko (`store.owner_id === currentUser.id`)** | **Diizinkan Penuh** | **Diizinkan HANYA pada Toko & Produk Miliknya Sendiri** (terverifikasi `WHERE store_id = myStore.id AND owner_id = currentUser.id`) |

- Jika user A mencoba meminta Virty mengubah/menghapus produk milik toko user B, backend wajib menolak dengan `{ ok: false, error: "FORBIDDEN_NOT_OWNER" }` dan Virty menjawab dengan sopan bahwa ia hanya dapat mengubah produk di toko milik user yang bersangkutan.
- Untuk aksi destruktif (`delete_product`), terapkan **konfirmasi 2 langkah**: Virty wajib menyebutkan nama produk & meminta persetujuan user terlebih dahulu sebelum mengeksekusi penghapusan (`confirmed: true`).

---

## 3. Daftar Lengkap Tool / Function Calling Virty

Daftarkan seluruh fungsi berikut pada konfigurasi LLM Function Calling (kompatibel dengan Gemini API / OpenAI / Anthropic tool schema) sesuai tabel database pada `dashboard.md`:

### A. Group READ / SEARCH Tools (Tersedia untuk SEMUA User)

1. **`search_products`** — Mencari produk di seluruh toko dalam database proyek.
   - **Parameters:**
     - `query` *(string, opsional)*: kata kunci nama barang/deskripsi.
     - `category_template` *(enum 10 kategori `virtual.md`, opsional)*: `kaos_pendek | kaos_panjang | celana_panjang | celana_pendek | sepatu | rok_panjang | rok_pendek | kemeja_pendek | kemeja_panjang | jaket`.
     - `min_price`, `max_price` *(number, opsional)*: rentang harga setelah diskon.
     - `only_discounted` *(boolean, opsional)*: hanya tampilkan yang sedang diskon.
     - `size` *(string, opsional)*: misal `"L"`, `"XL"`, `"42"`.
     - `color` *(string, opsional)*: nama warna, misal `"biru"`, `"hitam"`, `"krem"`.
     - `in_stock_only` *(boolean, default `true`)*.
     - `store_id` *(string, opsional)*: batasi pada satu toko tertentu.
     - `sort_by` *(enum, opsional)*: `cheapest | expensive | highest_discount | newest`.
     - `limit` *(number, default `10`, maks `20`)*.
   - **Return:** Daftar produk lengkap (id, nama, kategori 3D, harga, diskon, harga akhir, ukuran, warna, stok, foto, nama toko, `store_id`).

2. **`search_stores`** — Mencari toko UMKM di database termasuk **pencarian spasial terdekat**.
   - **Parameters:**
     - `query` *(string, opsional)*: nama toko atau nama kota/alamat.
     - `min_rating` *(number, opsional)*: rating minimal (misal `4.0`).
     - `has_category` *(enum 10 kategori, opsional)*: hanya toko yang menjual kategori pakaian tersebut.
     - `near_lat`, `near_lng`, `radius_km` *(number, opsional)*: query spasial PostGIS (`ST_DWithin`) / Haversine untuk mencari toko dalam radius tertentu dari posisi user.
     - `sort_by` *(enum, opsional)*: `highest_rating | most_reviews | nearest | newest`.
   - **Return:** Daftar toko (id, nama, gambar, alamat, `latitude`, `longitude`, jarak km jika ada, `rating_avg`, `rating_count`, jumlah produk).

3. **`get_store_detail`** — Mengambil profil lengkap toko, daftar produknya, serta ulasan/review terbaru.
   - **Parameters:** `store_id` *(string)* atau `store_name` *(string)*.
   - **Return:** Detail toko + rating + daftar `store_reviews` terbaru + ringkasan produk per kategori.

4. **`get_product_detail`** — Mengambil detail lengkap 1 produk beserta info toko pemiliknya.
   - **Parameters:** `product_id` *(string)*.

5. **`get_project_database_summary`** — Menjawab pertanyaan statistik/informasi umum tentang keseluruhan proyek dari database.
   - **Parameters:** `scope` *(enum: `overview | category_breakdown | top_stores | top_discounts | low_stock_my_store`)*.
   - **Return:** Agregasi real-time langsung dari database (total toko terdaftar, total produk per kategori 1–10, toko dengan rating tertinggi, daftar promo diskon terbesar, dll.).

### B. Group WRITE Tools (Hanya Aktif untuk Pemilik Toko — Terverifikasi `owner_id`)

6. **`get_my_store_products`** — Mengambil seluruh produk milik toko user yang sedang login (termasuk yang stoknya `0`) agar Virty bisa menemukan `product_id` secara akurat sebelum melakukan edit.
   - **Parameters:** `query` *(opsional)*, `category_template` *(opsional)*.

7. **`create_product`** — Menambahkan produk baru ke toko milik user & memajangnya ke Toko Virtual 3D.
   - **Parameters:**
     - `category_template` *(wajib, salah satu dari 10 kategori `.glb`)*.
     - `name` *(wajib, string)*.
     - `price` *(wajib, integer >= 0)*.
     - `discount_percent` *(opsional, default `0`)*.
     - `sizes` *(array of string, misal `["M", "L", "XL"]`)*.
     - `color_name` *(string, misal `"Navy"`)*.
     - `primary_color_hex` *(string HEX, misal `"#1E3A5F"` — otomatis diambil dari hasil ekstraksi foto jika user melampirkan foto di chat, atau dipetakan otomatis dari `color_name` bila belum ada foto)*.
     - `stock` *(wajib, integer >= 0)*.
     - `photo_url`, `pattern_texture_url`, `texture_mode`, `texture_scale` *(otomatis diisi bila user mengunggah foto pakaian pada pesan chat Virty)*.
   - **Efek Samping:** Menyimpan produk ke database dan mengirimkan sinyal `ui_actions: [{ type: "REFRESH_3D_STORE", storeId, focusCategory: category_template }]` agar rak 3D langsung menampilkan objek `.glb` baru tersebut!

8. **`update_product`** — Mengedit/mengubah satu atau beberapa field produk milik toko user (nama, kategori 3D, harga, diskon, ukuran, warna + hex 3D, stok, maupun foto/motif baru).
   - **Parameters:**
     - `product_id` *(wajib — jika user hanya menyebut nama produk, Virty wajib memanggil `get_my_store_products` terlebih dahulu untuk memastikan `product_id` yang tepat)*.
     - Field opsional yang ingin diubah: `name`, `category_template`, `price`, `discount_percent`, `sizes`, `color_name`, `primary_color_hex`, `stock`, `photo_url`, `pattern_texture_url`, `texture_mode`.
   - **Efek Samping:** Update database + sinyal `REFRESH_3D_STORE` agar perubahan warna/motif/kategori langsung terlihat di Toko Virtual 3D.

9. **`bulk_update_my_products`** — Mengubah harga/diskon/stok secara massal untuk produk di toko milik user sendiri (misal: *"Kasih diskon 20% untuk semua kemeja lengan panjang di tokoku"*).
   - **Parameters:** `filter_category` *(opsional)*, `filter_keyword` *(opsional)*, `set_discount_percent` *(opsional)*, `adjust_stock_delta` *(opsional)*, `set_stock` *(opsional)*.

10. **`delete_product`** — Menghapus produk dari toko milik user (dan mencabutnya dari rak 3D).
    - **Parameters:** `product_id` *(wajib)*, `confirmed` *(boolean — wajib `true` hanya setelah user mengonfirmasi penghapusan)*.

---

## 4. Alur Eksekusi Agentic Loop & Sinkronisasi Real-Time UI

1. **System Prompt & Persona Virty:**
   - Ramah, ceria, ringkas, berbahasa Indonesia natural (bisa menyesuaikan jika user berbahasa Inggris).
   - **Anti-Halusinasi:** Dilarang mengarang nama toko, harga, diskon, stok, atau rating. Semua informasi proyek wajib diambil melalui eksekusi *Function Calling* ke database.
   - Jika user pemilik toko meminta menambahkan produk tetapi ada data wajib yang belum disebutkan (misalnya harga atau kategori dari 10 jenis pakaian), Virty menanyakannya dengan singkat sebelum memanggil `create_product`.
2. **Multi-Step Tool Loop di Backend (`POST /api/virty/chat`):**
   - Terima `{ message, attachments?, context: { activeView, activeStoreId, userLatLng } }` + sesi user login.
   - Kirim riwayat percakapan + definisi tools (hanya sertakan *Write Tools* bila user terverifikasi memiliki toko) ke LLM.
   - Jalankan loop eksekusi tool (maksimal **5 langkah** per giliran) hingga LLM menghasilkan jawaban teks final yang terstruktur.
   - Kembalikan respons JSON:
     ```json
     {
       "reply": "Produk 'Jaket Denim Navy' berhasil ditambahkan ke rak Jaket tokomu!",
       "executed_tools": ["create_product"],
       "cards": {
         "products": [...],
         "stores": [...]
       },
       "ui_actions": [
         { "type": "REFRESH_3D_STORE", "storeId": "...", "focusCategory": "jaket" }
       ]
     }
     ```
3. **Reaksi Otomatis UI dari `ui_actions` & `cards`:**
   - **Kartu Toko di Chat:** Menampilkan gambar, nama, rating, serta 2 tombol aksi cepat: **"Lihat di Peta"** (`map.flyTo` ke pin toko di Mapbox) & **"Kunjungi Toko 3D"** (teleport masuk ke Toko Virtual 3D).
   - **Kartu Produk di Chat:** Menampilkan foto, warna swatch, harga/diskon, stok, serta tombol **"Lihat di Rak 3D"** (jika sedang di dalam toko 3D, kamera langsung fokus ke rak kategori produk tersebut).
   - **Sinkronisasi Live 3D:** Ketika Virty mengeksekusi `create_product`, `update_product`, `bulk_update_my_products`, atau `delete_product`, scene Toko Virtual 3D langsung me-refresh rak secara real-time tanpa reload halaman.

---

## 5. UI Floating Virty Companion & Integrasi Lampiran Foto

1. **Tombol Melayang Maskot Virty (Pojok Kanan Bawah):**
   - Selalu tersedia di **Dashboard Peta Mapbox** maupun di dalam **Toko Virtual 3D**.
   - Menampilkan avatar/mini 3D maskot burung **Virty** dengan indikator status (*Idle*, *Mendengarkan Mic*, *Berpikir / Memanggil Database*).
2. **Panel Chat Virty:**
   - **Input Bar Lengkap:**
     - Kolom ketik pesan (`Enter` untuk kirim).
     - **Tombol Mic (ElevenLabs STT):** Rekam suara → indikator gelombang suara + timer → otomatis transkripsi via `/api/virty/stt` → kirim ke Virty.
     - **Tombol Lampirkan Foto (`+ Foto`):** Khusus pemilik toko yang ingin langsung bilang lewat suara/ketikan: *"Virty, tambahkan kaos lengan pendek ini nama Kaos Batik Senja harga 120 ribu stok 10 ukuran M L XL"*. Foto otomatis diproses oleh `extractGarmentAppearance()` (dari `virtual.md`/`dashboard.md`) sehingga warna & motifnya langsung tersimpan dan tampil di 3D!
   - **Chip Saran Cepat (*Quick Prompts*):**
     - Untuk semua user: *"Cari kemeja di bawah 150rb"*, *"Toko rating tertinggi"*, *"Toko terdekat dariku"*.
     - Tambahan untuk pemilik toko: *"Tambah produk baru"*, *"Cek produk stok menipis"*, *"Beri diskon 10% semua kaos"*.
   - **Badge Transparansi Tool Call (Ringkas & Rapi):** Menampilkan indikator kecil seperti `✓ Mencari di database produk` atau `✓ Memperbarui rak 3D` agar user tahu Virty benar-benar mengeksekusi aksi di database.

---

## 6. Variabel Lingkungan (`.env.example`) & Struktur Modul

```env
# Speech-to-Text (ElevenLabs) — HANYA di sisi Server/Backend
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
ELEVENLABS_STT_MODEL=scribe_v3

# LLM Function Calling Provider (Gemini / OpenAI / Anthropic) — HANYA di sisi Server/Backend
AI_PROVIDER=gemini
AI_API_KEY=your_llm_api_key_here
AI_MODEL=gemini-2.5-flash

# Mapbox (dari dashboard.md)
VITE_MAPBOX_TOKEN=your_mapbox_public_token_here
```

```text
├── server/ (atau api/)
│   └── virty/
│       ├── sttRoute.ts           # Proxy POST /api/virty/stt -> ElevenLabs Scribe v3
│       ├── chatRoute.ts          # Endpoint POST /api/virty/chat + Agentic Function Calling loop
│       ├── toolDefinitions.ts    # JSON Schema 10 tools (Read untuk semua, Write untuk owner)
│       └── toolHandlers.ts       # Query database nyata + validasi ketat RBAC owner_id
└── src/
    └── virty/
        ├── VirtyWidget.ts        # Floating avatar Virty + panel chat + kartu produk/toko interaktif
        ├── VoiceRecorder.ts      # Rekaman MediaRecorder + waveform + kirim ke /api/virty/stt
        └── VirtyActionBridge.ts  # Penghubung ui_actions Virty ke Mapbox & Toko Virtual 3D
```

### Checklist Kriteria Selesai (*Definition of Done*):
- [ ] User dapat berinteraksi dengan Virty menggunakan **ketikan teks** maupun **suara/mic** yang ditranskripsikan melalui **ElevenLabs Speech-to-Text (`scribe_v3`)** via backend proxy aman.
- [ ] **Semua user** dapat meminta Virty mencari seluruh informasi proyek dari database (produk, kategori, harga/diskon, warna, ukuran, stok, toko, lokasi spasial terdekat, rating, review, dan ringkasan database).
- [ ] **User pemilik toko** dapat menyuruh Virty (via suara atau ketikan, dengan atau tanpa lampiran foto) untuk **menambah, mengedit, mengubah massal, dan menghapus produk di tokonya sendiri** dengan validasi keamanan `owner_id` di sisi backend.
- [ ] User non-pemilik atau pemilik toko lain **ditolak secara aman di backend** bila mencoba mengubah data toko milik orang lain.
- [ ] Penambahan atau perubahan produk melalui Virty **langsung memperbarui tampilan objek 3D (`.glb`)** di Toko Virtual 3D secara real-time, dan hasil pencarian toko bisa langsung diarahkan ke pin Mapbox atau teleport ke Toko Virtual 3D.
