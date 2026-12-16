# Instruksi Pembuatan Virty — AI Agent (Function Calling Database + Voice STT Groq)

> **Pembaruan implementasi (2026-12-12):**
> 1. **STT utama sekarang Groq Whisper (`whisper-large-v3-turbo`, free tier)** lewat `GROQ_API_KEY`. Bila key kosong atau transkripsi server gagal (mis. kuota habis), frontend otomatis memakai **Web Speech API browser** (`frontend/src/virty/WebSpeech.ts`, lang `id-ID`) sebagai fallback — tanpa backend dan tanpa biaya. ElevenLabs sudah dihapus total dari kode dan konfigurasi.
> 2. **Virty kini agen penuh, bukan sekadar chatbot.** Tool baru untuk semua user login: `create_store` (membuat toko, field kurang dikonfirmasi dulu), `visit_store`, `show_store_on_map`, `apply_store_filters` (filter Dashboard otomatis, termasuk wilayah via `region`), `focus_product`, `walk_to` (menggerakkan avatar berjalan ke rak kategori — walau raknya kosong — kasir, ruang coba, atau pintu masuk), `add_to_cart`, `try_on_product` (ruang coba + auto-pakai via `?wear=`; juga mengganti pakaian dari dalam ruang coba), `open_cart`, `exit_store`, `open_page` (buka halaman dashboard/orders/voucher/profile/home), `exit_tryon` (ruang coba → toko), `remove_garment` (lepas pakaian yang dipakai di ruang coba). Aksi dikirim sebagai `ui_actions` dan dieksekusi frontend lewat event bus `virty:action`. Izin tulis produk tetap khusus pemilik; hapus produk tetap butuh tombol konfirmasi.
> 3. **Foto produk WAJIB; warna & motif 3D hanya dari foto.** `create_product` menolak tanpa foto terlampir (`MISSING_PHOTO`); Virty wajib meminta pengguna mengirim foto lewat tombol foto di widget sebelum membuat produk, dan dilarang meminta pengguna mengetik nama/kode warna (tidak ada lagi input warna manual di form maupun tool). Foto asli diunggah ke bucket `product-photos` (kolom `products.photo_url`), warna/motif diekstrak otomatis di browser, dan foto tampil di panel detail produk saat pembeli menekan barang serta di kartu produk chat Virty. Ganti warna/motif/foto lewat `update_product` + `use_attached_photo=true` dengan foto baru terlampir (`NO_ATTACHMENT` bila tanpa foto). Form `ProductStudio` juga mewajibkan unggah foto dan menghapus field warna/koreksi warna manual.
> 4. **Filter wilayah Dashboard lewat parameter `region`.** "Alihkan peta ke kota Bogor" wajib mengisi `apply_store_filters.region` (bukan `query`); frontend menyelesaikannya ke kabupaten/kota yang sama dengan pemilih wilayah manual (`detectRegionFromAddress`), menyetel filter sidebar, dan menerbangkan peta ke wilayah itu. Nama wilayah tak dikenal menghasilkan notice, bukan filter search.
> 5. **Gerakan otomatis Virty = berjalan kaki realistis, bukan terbang.** `walk_to`/`focus_product` memakai pathfinding A* pada grid navigasi (mengelilingi rak/meja/dinding, sudut tidak dipotong), kecepatan jalan normal (2,35 m/dtk) dengan ritme langkah & collision yang sama seperti gerakan manual, lalu berhenti ±1,6–2,2 m di depan rak/kasir/ruang coba dan menoleh ke objek. Joystick/keyboard membatalkan auto-walk; bila tersangkut, rute direncanakan ulang (maks 2 kali).
> 6. **Virty hadir di semua halaman utama dan tahu halaman aktif.** Widget dipasang di Dashboard, toko 3D, ruang coba (`TryOnExperience`), pesanan & voucher (`PaymentShell` via `VirtyPageWidget`), dan profil. `context.active_view` kini menerima `dashboard | store | tryon | orders | voucher | profile | home` (divalidasi backend di `normalizeContext`). `open_page` membuka halaman lewat fallback navigasi widget (`VIRTY_PAGE_PATHS`); di ruang coba Virty bisa melepas pakaian (`remove_garment`, slot top/bottom/shoes atau lepas semua), mengganti pakaian (`try_on_product`), mengisi keranjang (`add_to_cart`), dan kembali ke toko (`exit_tryon`).
> 7. **Logout lewat Virty.** Tool `logout` (tanpa argumen) mengirim aksi `LOGOUT`; widget menutup sesi Supabase (`auth.signOut`), menghapus riwayat chat sessionStorage, lalu mengarahkan ke `/login`. Ditangani di fallback widget sehingga berlaku dari halaman mana pun. Hanya dipanggil bila pengguna jelas meminta log out — keluar toko/ruang coba tetap `exit_store`/`exit_tryon`.
> 8. **Tombol "lokasi saya" di peta Dashboard.** Kontrol MapLibre baru di bawah tombol 3D (`createLocateControl` di `StoreMap.tsx`): mengambil lokasi perangkat, menampilkan dot pengguna, dan memusatkan peta ke sana tanpa mengubah filter. Handler `locateMe` di `DashboardApp`; ikon berputar selama pencarian, notice bila izin lokasi ditolak.
> 9. **Upgrade agen penuh (analitik, toko, keranjang, ruang coba, peta, streaming, vision).**
>    - **Analitik & pesanan:** `get_sales_summary` (omzet/transaksi/produk terlaris; periode today/7d/30d/all; khusus pemilik, query langsung ke tabel `orders` via `sales.go`), `get_store_orders` (pesanan masuk sebagai penjual), `get_my_orders` (pesanan pengguna sebagai pembeli, semua user).
>    - **Toko:** `create_store` dibatasi **1 toko per pengguna** (`STORE_LIMIT`) dan alamat tanpa koordinat dicari otomatis lewat **geocoding Nominatim** (`geocode.go`, gratis); `update_store` (nama/alamat/lokasi/fasad/foto), `update_store_theme` (preset/warna/lantai/lampu/jendela/tagline/logo, merge dengan tema sekarang), `delete_store` (`mode` **wajib** dipilih pengguna — tanpa itu `MISSING_MODE` dan model harus bertanya dulu; dua pilihan: **nonaktifkan** soft-delete, atau **permanen** hard delete yang menghapus produk & ulasan; keduanya lewat tombol konfirmasi, permanen ditolak bila toko punya riwayat pesanan). Aksi `STORE_UPDATED`/`STORE_DELETED` memuat ulang daftar toko di Dashboard.
>    - **Produk massal:** `bulk_update_my_products` kini juga bisa mengubah harga & kategori; `bulk_delete_my_products` menghapus banyak produk cukup dari nama/kategori (maks 100) — tetap lewat konfirmasi massal (`confirm_delete_product_ids`), produk toko lain dilewati per item.
>    - **Keranjang penuh:** `update_cart_item` (jumlah absolut per baris produk+ukuran; 0 = hapus), `remove_from_cart` (per produk/ukuran), `clear_cart`. Isi keranjang dilaporkan frontend tiap pesan (`context.cart`) sehingga Virty tidak perlu bertanya. `add_to_cart` dari luar toko mengantar pengguna ke toko produk itu lewat antrean aksi lintas halaman (`queueVirtyAction`/`consumeQueuedVirtyAction`).
>    - **Ruang coba penuh:** `camera` (on/off/flip), `take_hd_photo` (Foto HD OpenAI, tetap lewat dialog persetujuan biaya), `download_photo` (Foto HD bila ada, else snapshot kamera). Pakaian yang dipakai dilaporkan lewat `context.worn`; mutasi keranjang juga tersedia di ruang coba dan melepas pakaian yang produknya dihapus.
>    - **Peta penuh:** `locate_me` (menekan tombol lokasi saya) dan `set_map_view` (koordinat bebas + zoom 3–20 + pitch 0–70), hanya di Dashboard. Filter aktif dilaporkan lewat `context.filters` + `selected_store_id`/`selected_product_id`.
>    - **Streaming & vision:** endpoint baru `POST /api/v1/virty/chat/stream` (SSE: kejadian `tool`, `delta`, `done`, `error`); widget menampilkan jawaban bertahap + badge tool berjalan, dengan fallback ke `/chat` bila streaming gagal. Foto terlampir kini benar-benar **dilihat model** (OpenAI `image_url`, Gemini `inlineData`/`fileData`), bukan hanya metadata warna. Lampiran foto bertahan sampai benar-benar dipakai (`attachment_consumed`).
>    - **Best practice lain:** riwayat 20 giliran, loop agen maks 8 langkah, TTS opsional "Bacakan jawaban Virty" (Web Speech Synthesis, gratis), widget juga dipasang di beranda (landing), konteks keranjang/pakaian/filter divalidasi & dibatasi di backend (`sanitizeCart/sanitizeWorn/sanitizeFilters`).
> 10. **Batch otomasi lanjutan (voucher, restore, bulk-semua, detail pesanan, memori lintas sesi).** Keputusan produk: **payment/checkout, ubah status/refund pesanan, dan tulis ulasan tetap MANUAL** — tidak diotomasikan Virty.
>    - **Voucher (khusus pemilik):** `verify_voucher` (baca: status pesanan/voucher, total, barang, `can_redeem`) dan `redeem_voucher` (sekali pakai, tidak bisa dibatalkan). Sejak perbaikan keamanan #11, `redeem_voucher` **tidak langsung menukar**: tool memverifikasi lalu mengembalikan `confirm_redeem` dan pengguna wajib menekan tombol konfirmasi; eksekusi terjadi di `Agent.confirmRedeem` tanpa melibatkan model. Memakai repository + signer HMAC yang sama dengan endpoint voucher HTTP (`vouchers.go` → `PaymentVouchers`); kepemilikan diperiksa di backend (`order.Store.OwnerID`), QR palsu ditolak (`INVALID_VOUCHER_SIGNATURE`). Aktif hanya bila `MIDTRANS_SERVER_KEY` + `VOUCHER_HMAC_SECRET` terisi; tanpa itu tool menjawab `VOUCHERS_UNAVAILABLE`.
>    - **Restore (pembatal soft delete):** `restore_product` (pulihkan produk nonaktif berdasarkan `filter_keyword`/`filter_category`/`all_products=true`, maks 100) dan `restore_store` (aktifkan kembali toko nonaktif milik pengguna; kepemilikan ditegakkan di SQL). Penghapusan produk selalu hanya menonaktifkan; pada toko, mode `deactivate` juga hanya menonaktifkan (bisa dikembalikan), sedangkan mode `permanent` menghapus sungguhan dan tidak bisa dipulihkan.
>    - **Bulk semua produk:** `bulk_delete_my_products` menerima `all_products=true` untuk menghapus SEMUA produk toko — tetap lewat daftar + tombol konfirmasi massal, maks 100.
>    - **Detail pesanan:** `open_page` menerima `order_code` (format `ORD-YYYYMMDD-XXXXXX`, hanya dengan `page="orders"`) → widget membuka `/pesanan/{code}`. Kode diambil dari `get_my_orders`/`get_store_orders`, bukan dikarang.
>    - **Memori lintas sesi/perangkat:** tabel baru `virty_messages` (migrasi `0007_virty_memory.sql`, RLS per pengguna, dipangkas ke 60 giliran terbaru). Backend memuat riwayat server sebagai sumber utama tiap giliran (`memory.go`) dan menyimpan giliran user+assistant setelah menjawab; gagal memuat/menyimpan tidak fatal (fallback riwayat klien). Endpoint baru `GET /api/v1/virty/history` dipakai widget untuk menampilkan riwayat saat tab/perangkat baru (sessionStorage tetap jadi cache lokal).
>    - **Foto lama saat edit sudah otomatis:** `update_product` mempertahankan foto lama bila tidak ada foto baru terlampir — tidak perlu parameter tambahan. Pindah produk antar toko tetap tidak didukung (batas 1 toko per pengguna).
> 11. **Perbaikan keamanan & integritas data (hasil audit).**
>    - **Retry streaming tidak lagi menjalankan tool dua kali.** Widget hanya jatuh kembali ke `/chat` bila belum ada kejadian SSE apa pun (`receivedEvent`); bila event `tool`/`delta` sudah tiba lalu koneksi putus, giliran tidak diulang (mencegah produk duplikat, stok terpotong ganda, keranjang ganda).
>    - **`redeem_voucher` lewat konfirmasi 2 langkah** (lihat #10): satu-satunya aksi ireversibel selain hapus kini tidak bisa dipicu isi percakapan/prompt injection (mis. instruksi tersembunyi di ulasan).
>    - **Batas 1 toko aktif per pengguna ditegakkan di SEMUA lapisan:** guard SQL di `dashboard.CreateStore` (berlaku juga untuk form manual), guard `RestoreStore` (restore ditolak bila masih ada toko aktif → `ErrStoreLimit`/`STORE_LIMIT`), dan **unique index parsial** `stores_one_active_per_owner` (migrasi `0008_store_limit.sql`) menutup celah request paralel. Migrasi juga menonaktifkan duplikat lama (soft delete, yang terbaru dipertahankan). Toko nonaktif tidak dihitung, jadi pemilik bisa membuat toko baru setelah menghapus tokonya.
>    - **Foto produk/toko/logo wajib https + allowlist host.** `validateImageRef` menolak http dan host eksternal; hanya data URL gambar (png/jpeg/webp) atau URL storage yang diizinkan (Cloudinary/Supabase). `main.go` mengunci allowlist ke host `SUPABASE_URL` proyek ini + `res.cloudinary.com` (`dashboard.SetImageHostAllowlist`). Mencegah tracking pixel/konten eksternal/phishing yang ditampilkan ke pembeli. Sejak #12, foto produk/toko (`imageUrl`/`image_url`) bahkan menolak data URL — wajib URL hasil unggahan.
> 12. **Pengerasan lanjutan (audit #5–#10) + penyimpanan gambar Cloudinary.**
>    - **#5 Batas tulis Virty:** tool yang menulis ke database (`create_product`, `update_product`, `bulk_update_my_products`, `create_store`, `update_store`, `update_store_theme`, `restore_product`, `restore_store`) dan jalur konfirmasi kini dibatasi **60/menit per pengguna** (`Agent.WriteLimiter`, parity dengan batas tulis dashboard) — satu giliran chat tidak bisa lagi melipatgandakan tulis. Kelebihan batas menjawab `WRITE_RATE_LIMITED`.
>    - **#6 Lampiran tidak hilang saat gagal:** `consumed=true` hanya diset setelah `update_product`/`update_store`/`update_store_theme` benar-benar tersimpan; bila validasi/simpan gagal, foto tetap terlampir dan pengguna tidak perlu mengunggah ulang.
>    - **#7 Batas baris SSE:** `postSSE` memakai `bufio.Scanner` dengan token maksimum 1 MB — server LLM jahat tidak bisa menghabiskan memori lewat satu baris tak berujung.
>    - **#8 Geocoding sopan:** Nominatim di-throttle global minimal 1,1 detik antar-request dan hasilnya di-cache (sukses 24 jam, gagal 5 menit, maks 1000 entri) — sesuai kebijakan penggunaan Nominatim dan mengurangi alamat user yang dikirim ke pihak ketiga.
>    - **#9 Foto wajib URL storage:** `validatePhotoURL` menolak data URL untuk foto produk & toko (mencegah jutaan karakter base64 masuk DB dan respons pencarian). Tekstur motif dan logo tema tetap boleh data URL kecil.
>    - **#10 Riwayat aman & bisa dihapus:** `GET/DELETE /api/v1/virty/history` punya rate limit sendiri (20/menit, tidak memakan kuota chat); tombol tempat sampah di header widget menghapus riwayat server + lokal (`Memory.ClearHistory`). Migrasi `0009_virty_memory_lockdown.sql` mencabut policy INSERT `virty_messages` (pengguna tidak bisa menyisipkan giliran "assistant" palsu; tulis hanya lewat backend) dan menambah policy DELETE milik sendiri.
>    - **Cloudinary sebagai penyimpanan utama gambar** (foto produk, foto toko, tekstur motif): unggahan **signed upload** — browser meminta tanda tangan ke `POST /api/v1/uploads/sign` (auth, 30/menit; paket `internal/uploads`), lalu mengunggah langsung ke Cloudinary. `CLOUDINARY_API_SECRET` tidak pernah ke browser; folder tujuan dikunci server per jenis gambar. Bila `CLOUDINARY_CLOUD_NAME`/`CLOUDINARY_API_KEY`/`CLOUDINARY_API_SECRET` kosong atau unggahan gagal, frontend jatuh kembali ke Supabase Storage (`upload-image.ts`); URL foto lama tetap valid karena kedua host ada di allowlist.
> 13. **Perbaikan hasil uji coba pengguna (pertanyaan informasi, typo STT, back setelah logout).**
>    - **Pertanyaan informasi dijawab, bukan sekadar menyetel filter.** `search_stores` menerima parameter `region` (nama kota/kabupaten, dicocokkan ke alamat toko via ILIKE) dan executor meneruskannya ke `StoreFilter.Region`. Prompt agen + deskripsi tool membedakan tegas: *"ada toko apa saja di Bogor?"* = `search_stores` + ringkasan teks dari hasil (nama, jumlah, rating); *"alihkan peta ke Bogor"* = `apply_store_filters`. Pertanyaan informasi tidak boleh menghasilkan aksi `APPLY_STORE_FILTERS`.
>    - **STT lebih tahan typo:** keyterms Groq diperluas (kata perintah UI: keranjang/kasir/ruang coba/rak/peta/pesanan/voucher/omzet/logout dll. + kota besar), `temperature=0` untuk decoding deterministik, dan `normalizeTranscript` memperbaiki salah dengar brand/perintah yang tidak ambigu (`virti/firti/viti` → Virty, `virtuali` → Virtualy, `log out/lok out` → logout) dengan word boundary sebelum teks masuk ke agen.
>    - **Back setelah logout tidak lagi menampilkan halaman terautentikasi:** logout memakai `window.location.replace("/login")` (navigasi penuh membuang cache router Next); komponen baru `AuthSessionGuard` (root layout) mengecek ulang sesi saat halaman dipulihkan dari bfcache (`pageshow.persisted`) dan saat `SIGNED_OUT` (mis. logout dari tab lain); middleware menyetel `Cache-Control: no-store` untuk `/dashboard`, `/pesanan`, `/profile` (profil kini juga diproteksi middleware).

> 14. **Hapus toko dua mode: nonaktifkan atau permanen.**
>    - `delete_store` menerima `mode` yang **wajib dipilih pengguna lebih dulu**; tanpa `mode` tool menolak dengan `MISSING_MODE` (tidak menyiapkan konfirmasi apa pun) sehingga Virty harus bertanya: nonaktifkan atau hapus permanen? **`deactivate`** hanya menonaktifkan — hilang dari peta, produk/ulasan/riwayat pesanan tetap tersimpan, bisa diaktifkan lagi lewat `restore_store`; **`permanent`** menghapus baris toko sungguhan (hard delete) sehingga produk & ulasannya ikut hilang (`ON DELETE CASCADE`) dan **tidak bisa dipulihkan**. Prompt hanya memakai `permanent` bila pengguna eksplisit meminta ("hapus permanen"/"hapus total").
>    - Kedua mode tetap lewat **tombol konfirmasi** di luar loop LLM: `store` → `confirm_delete_store_id`, `store_purge` → `confirm_purge_store_id` (kartu berbeda dengan peringatan tebal "tidak bisa dipulihkan").
>    - **Toko yang sudah punya riwayat pesanan tidak bisa dihapus permanen** (`orders.store_id` memakai `ON DELETE RESTRICT`): repository mengembalikan `dashboard.ErrStoreHasOrders`, Virty menjelaskan bahwa catatan transaksi harus tetap ada dan menawarkan nonaktifkan saja. Endpoint HTTP baru: `DELETE /api/v1/stores/{storeID}/permanent` (pemilik; `409 store_has_orders`).
>    - Hapus permanen otomatis membuka slot "1 toko aktif", jadi pemilik bisa langsung membuat toko baru. Aset gambar di Cloudinary/Storage tidak ikut dihapus (append-only), hanya tidak lagi dirujuk.

> 15. **"Buka toko saya" tidak lagi ditanya balik.**
>    - `visit_store` **tanpa `store_id`/`store_name` kini membuka toko milik pengguna sendiri** (`tools_agent.go` → `visitStore`); bila pengguna tidak punya toko aktif, tool menjawab `NO_STORE` dan menyarankan `restore_store` (toko dinonaktifkan) atau `create_store` (mulai berjualan). Sebelumnya tool menolak `MISSING_STORE`, sehingga model terpaksa menanyakan nama toko.
>    - Prompt agen memetakan tegas: *"buka toko saya" / "buka tokoku" / "masuk ke toko saya" / "saya ingin buka toko"* = `visit_store` tanpa argumen — **bukan** `create_store`, dan tanpa pertanyaan nama/alamat/"toko yang mana". `create_store` dibatasi untuk permintaan membuat toko baru, dan pada pengguna yang sudah punya toko prompt melarang menawarkannya (batas 1 toko).
>    - **Aturan anti-interogasi global di prompt:** maksimal SATU pertanyaan singkat per balasan, hanya untuk data wajib yang belum ada di konteks; dilarang menanyakan ulang hal yang sudah tercantum (nama toko pengguna, isi keranjang, produk yang dibuka, halaman aktif), dan jawaban pendek seperti "ya"/"iya"/"betul" diperlakukan sebagai **persetujuan**, bukan nama/data.
>    - `create_store` saat pengguna sudah punya toko menjawab `STORE_LIMIT` sambil menyebut nama tokonya dan mengarahkan ke `visit_store`/`update_store`.
>    - Test regresi: `TestVisitStoreDefaultsToOwnStore` (aksi `VISIT_STORE` ke toko sendiri) dan `TestVisitStoreWithoutOwnStoreReturnsNoStore` (`NO_STORE`).

> **Cara Pakai Dokumen Ini:**  
> Berikan file `virty.md` ini (bersama `virtual.md`, `landing.md`, dan `dashboard.md`) kepada AI Coding Agent sebagai spesifikasi pembuatan **Virty AI Assistant**. AI wajib membangun asisten cerdas yang dapat digunakan lewat **ketikan (text chat)** maupun **suara/mic (Speech-to-Text Groq Whisper, fallback Web Speech API)** serta memiliki kemampuan **AI Function Calling** terhubung langsung ke keseluruhan database proyek dengan kontrol hak akses (*role-based access*).

---

## Peran & Tujuan Utama untuk AI

Kamu adalah **Senior AI Agent Engineer & Fullstack Developer** (ahli LLM Function Calling / Tool Use, keamanan RBAC backend, integrasi Audio/Speech-to-Text Groq Whisper + Web Speech API, dan sinkronisasi UI real-time dengan MapLibre & Three.js).

Tugasmu adalah membangun fitur **Virty AI Assistant** yang hadir di **Dashboard Peta Spasial (`MapLibre`)**, **Toko Virtual 3D (`/simulation/[storeName]`)**, **Ruang Coba**, **Pesanan & Voucher**, serta **Profil**:
1. **Input Dual-Mode (Ketikan + Suara Mic):** User dapat mengetik pesan (plus opsional melampirkan foto produk) atau berbicara langsung lewat tombol mikrofon yang ditranskripsikan ke teks menggunakan **Groq Whisper (`whisper-large-v3-turbo`, free tier)** — dengan **Web Speech API browser** sebagai fallback gratis bila Groq tidak dikonfigurasi atau sedang gagal.
2. **Pencarian Menyeluruh Database (Untuk SEMUA User):** Seluruh user yang login (pembeli, pengunjung, maupun pemilik toko) dapat meminta Virty mencari informasi apa pun di seluruh database proyek — produk, harga, diskon, ukuran, warna, stok, toko terdekat (data spasial), rating, review, hingga statistik ringkas proyek.
3. **Manajemen Produk Otomatis (Khusus User Pembuat Toko):** User yang memiliki toko dapat menyuruh Virty lewat teks atau suara untuk **menambah (*Create*), mengedit/mengubah (*Update*), dan menghapus produk** pada **tokonya sendiri**, sekaligus **otomatis menyinkronkan tampilan 3D (`.glb`)** di Toko Virtual 3D milik toko tersebut!

---

## 1. Integrasi Mikrofon — Speech-to-Text (STT)

### Alur Kerja Audio (Browser → Backend Proxy → Groq Whisper → Virty Chat)
> **Aturan Keamanan Wajib:** `GROQ_API_KEY` **TIDAK BOLEH** disimpan atau dipanggil langsung dari frontend/browser. Semua permintaan transkripsi wajib melewati endpoint backend `POST /api/v1/virty/stt`.

1. **Perekaman Audio di Frontend (`VoiceRecorder.ts`):**
   - Sediakan tombol **Mic** di sebelah kolom input chat Virty (mendukung mode *klik untuk mulai rekam → klik lagi untuk berhenti & kirim*, serta animasi *audio waveform* + animasi maskot Virty sedang mendengarkan).
   - Gunakan Web API `navigator.mediaDevices.getUserMedia({ audio: true })` + `MediaRecorder` (format `audio/webm;codecs=opus` atau fallback `audio/mp4`).
   - Tangani *edge case* dengan ramah: izin mikrofon ditolak, perangkat tidak punya mic, atau durasi rekaman terlalu singkat (< 0.5 detik).
2. **Transkripsi di Backend (`POST /api/v1/virty/stt`):**
   - Terima file audio (`multipart/form-data`) dari frontend, batas 10 MB dan durasi rekaman 60 detik.
   - Kirim ke **Groq Speech-to-Text** (`backend/internal/virty/stt_groq.go`):
     - **Endpoint REST:** `POST https://api.groq.com/openai/v1/audio/transcriptions` (kompatibel OpenAI, multipart).
     - **Header:** `Authorization: Bearer <GROQ_API_KEY>`.
     - **Parameter:**
       - `model`: `"whisper-large-v3-turbo"` (default; bisa diubah via `GROQ_STT_MODEL`).
       - `language`: `"id"` — kode ISO-639-1, **bukan** `"ind"`.
       - `response_format`: `"json"` (balasan `{ "text": ... }`).
       - `prompt`: konteks + daftar istilah domain (`STTKeyterms`: "Virty", "kaos lengan pendek", "kemeja lengan panjang", "jaket", "denim", dll) sebagai pengganti `keyterms` ElevenLabs — maksimal 224 token. Bila Groq menolak prompt (HTTP 400/422), permintaan diulang sekali tanpa prompt.
3. **Fallback Gratis — Web Speech API (`frontend/src/virty/WebSpeech.ts`):**
   - Dipakai otomatis bila `GROQ_API_KEY` kosong (`GET /api/v1/virty/status` → `stt: false`) sehingga frontend memilih `WebSpeechRecorder` dengan `lang: "id-ID"`, `continuous: true`, `interimResults: true`.
   - Juga dipakai saat runtime bila transkripsi server gagal dengan status 429/502/503/504 atau jaringan putus: widget menampilkan notifikasi beralih ke suara browser.
   - Audio tidak menyentuh backend pada mode ini (Chrome/Edge mengirim audio ke server Google; Firefox belum mendukung).
4. **Integrasi Hasil Transkrip ke Chat:**
   - Kembalikan `{ text: transcript }` ke frontend.
   - Tampilkan teks hasil transkrip sebagai pesan user di chat dan **langsung teruskan ke endpoint AI Function Calling** (`POST /api/v1/virty/chat`) — sediakan pula opsi toggle *"Kirim otomatis setelah selesai bicara"* atau *"Edit teks dulu sebelum kirim"*.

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
     - `stock` *(wajib, integer >= 0)*.
     - `store_id` *(opsional bila user punya banyak toko)*.
     - **Foto produk wajib terlampir pada pesan ini** (tombol foto di widget). Warna utama/sekunder, mode tekstur, motif, nama warna, dan `photo_url` seluruhnya diisi otomatis dari lampiran (`attachment.image_url` + hasil ekstraksi browser). Tanpa foto, tool menolak dengan `MISSING_PHOTO` dan Virty meminta foto dulu. Tidak ada parameter warna manual.
   - **Efek Samping:** Menyimpan produk ke database dan mengirimkan sinyal `ui_actions: [{ type: "REFRESH_3D_STORE", storeId, focusCategory: category_template }]` agar rak 3D langsung menampilkan objek `.glb` baru tersebut!

8. **`update_product`** — Mengedit/mengubah satu atau beberapa field produk milik toko user (nama, kategori 3D, harga, diskon, ukuran, stok, maupun warna/motif/foto baru).
   - **Parameters:**
     - `product_id` *(wajib — jika user hanya menyebut nama produk, Virty wajib memanggil `get_my_store_products` terlebih dahulu untuk memastikan `product_id` yang tepat)*.
     - Field opsional yang ingin diubah: `name`, `category_template`, `price`, `discount_percent`, `sizes`, `stock`.
     - `use_attached_photo` *(boolean — `true` untuk mengganti warna/motif/foto dengan foto baru yang dilampirkan pada pesan ini; wajib ada foto, bila tidak tool menolak dengan `NO_ATTACHMENT`)*.
   - **Efek Samping:** Update database + sinyal `REFRESH_3D_STORE` agar perubahan warna/motif/kategori langsung terlihat di Toko Virtual 3D.

9. **`bulk_update_my_products`** — Mengubah harga/diskon/stok secara massal untuk produk di toko milik user sendiri (misal: *"Kasih diskon 20% untuk semua kemeja lengan panjang di tokoku"*).
   - **Parameters:** `filter_category` *(opsional)*, `filter_keyword` *(opsional)*, `set_discount_percent` *(opsional)*, `adjust_stock_delta` *(opsional)*, `set_stock` *(opsional)*.

10. **`delete_product`** — Menghapus produk dari toko milik user (dan mencabutnya dari rak 3D).
     - **Parameters:** `product_id` *(wajib)*, `confirmed` *(boolean — wajib `true` hanya setelah user mengonfirmasi penghapusan)*.
     - Tidak langsung terhapus: respons membawa `confirm_delete` dan penghapusan hanya dijalankan lewat tombol konfirmasi (`confirm_delete_product_id`).

11. **`bulk_delete_my_products`** — Minta penghapusan banyak produk sekaligus cukup dari nama/kategorinya (misal: *"hapus semua sepatu di tokoku"*). Wajib `filter_keyword`, `filter_category`, atau `all_products=true` (SEMUA produk toko); maks 100 produk. Respons membawa `confirm_delete` kind `products` (daftar produk); eksekusi lewat `confirm_delete_product_ids`. Produk toko lain dilewati per item, bukan menggagalkan semuanya. Produk yang terhapus bisa dipulihkan lewat `restore_product`.

12. **`get_sales_summary` / `get_store_orders` / `get_my_orders`** — Analitik & pesanan. `get_sales_summary` (khusus pemilik): omzet, transaksi paid/pending/batal, rata-rata nilai pesanan, produk terlaris; `period` = today/7d/30d/all. `get_store_orders`: pesanan masuk toko user sebagai penjual. `get_my_orders` (semua user): pesanan user sebagai pembeli. Semua angka dari tabel `orders` — dilarang mengarang.

13. **`create_store` / `update_store` / `update_store_theme` / `delete_store`** — Manajemen toko lewat prompt/suara. `create_store` dibatasi 1 toko per pengguna (`STORE_LIMIT`); lokasi dari koordinat user, else geocoding alamat (Nominatim), else `MISSING_LOCATION`. `update_store` mengubah nama/alamat/lokasi/fasad/foto (`use_attached_photo`). `update_store_theme` mengubah preset/warna/lantai/lampu/jendela/tagline/logo dengan merge nilai sekarang. `delete_store` punya parameter `mode` yang **wajib** dan harus dipilih pengguna: tanpa `mode` tool menolak (`MISSING_MODE`) dan Virty wajib bertanya lebih dulu. `deactivate` = nonaktifkan/siap dipulihkan (konfirmasi `confirm_delete_store_id`); `permanent` = hard delete, produk & ulasan ikut hilang (konfirmasi `confirm_purge_store_id`, ditolak bila toko punya riwayat pesanan).

14. **`add_to_cart` / `update_cart_item` / `remove_from_cart` / `clear_cart`** — Kendali keranjang penuh. `add_to_cart` memvalidasi stok & ukuran (`MISSING_SIZE` bila multi-ukuran belum dipilih); produk dari toko lain boleh — frontend mengantar user ke toko itu lewat antrean aksi. `update_cart_item` menyetel jumlah absolut per baris (0 = hapus, maks 20 & stok). `remove_from_cart` per produk/ukuran. `clear_cart` mengosongkan. Mutasi butuh toko aktif (`NOT_IN_STORE`); isi keranjang terbaru selalu ada di `context.cart`.

15. **Tool agen UI lainnya** — `visit_store` (tanpa argumen = toko milik pengguna sendiri, dipakai untuk "buka toko saya"), `show_store_on_map`, `apply_store_filters` (termasuk `region`), `locate_me`, `set_map_view` (zoom/pitch bebas, hanya Dashboard), `focus_product`, `walk_to` (rack/cashier/fitting_room/entrance), `try_on_product`, `open_cart`, `exit_store`, `open_page` (dashboard/orders/voucher/profile/home; `order_code` opsional dengan `page="orders"` membuka detail `/pesanan/{code}`), `exit_tryon`, `remove_garment` (top/bottom/shoes/semua), `camera` (on/off/flip), `take_hd_photo`, `download_photo`, `logout`, `restore_store`. Semuanya mengirim `ui_actions` yang dieksekusi halaman aktif atau fallback navigasi widget.

16. **`verify_voucher` / `redeem_voucher`** — Voucher ambil-di-toko (khusus pemilik). `verify_voucher` hanya membaca: status pesanan & voucher (active/redeemed/expired), total, barang, `can_redeem`; menerima kode `VRT-XXXX-XXXX` atau isi QR lengkap (tanda tangan HMAC diverifikasi). `redeem_voucher` menukar voucher aktif menjadi redeemed — **sekali pakai, tidak bisa dibatalkan**, hanya dipanggil bila pengguna jelas meminta menukar. Kepemilikan diperiksa di backend (`order.Store.OwnerID`); voucher toko lain ditolak `FORBIDDEN_NOT_OWNER`. Fitur mati bila `MIDTRANS_SERVER_KEY` kosong (`VOUCHERS_UNAVAILABLE`). **Checkout/pembayaran, ubah status/refund pesanan, dan tulis ulasan sengaja TIDAK diotomasikan** — tetap lewat UI manual.

17. **`restore_product` / `restore_store`** — Membatalkan soft delete. `restore_product` (khusus pemilik) memulihkan produk nonaktif berdasarkan `filter_keyword`/`filter_category`/`all_products=true` (maks 100) dan langsung memajang kembali ke rak 3D. `restore_store` mengaktifkan kembali toko nonaktif milik pengguna (kepemilikan ditegakkan di SQL; `NO_INACTIVE_STORE` bila tidak ada) dan memunculkannya lagi di peta lewat aksi `STORE_CREATED`. **Restore tidak berlaku untuk hapus permanen** (`delete_store` mode `permanent`).

---

## 4. Alur Eksekusi Agentic Loop & Sinkronisasi Real-Time UI

1. **System Prompt & Persona Virty:**
   - Ramah, ceria, ringkas, berbahasa Indonesia natural (bisa menyesuaikan jika user berbahasa Inggris).
   - **Anti-Halusinasi:** Dilarang mengarang nama toko, harga, diskon, stok, atau rating. Semua informasi proyek wajib diambil melalui eksekusi *Function Calling* ke database.
   - Jika user pemilik toko meminta menambahkan produk tetapi ada data wajib yang belum disebutkan (misalnya harga atau kategori dari 10 jenis pakaian), Virty menanyakannya dengan singkat sebelum memanggil `create_product`. **Foto produk wajib**: bila pesan belum membawa foto, Virty meminta pengguna mengirim foto lewat tombol foto dan tidak memanggil `create_product` sampai fotonya ada. Warna tidak pernah ditanyakan sebagai teks — warna & motif diambil dari foto.
   - **Navigasi 3D:** perintah seperti "antar aku ke rak jaket", "aku mau ketemu kasir", "jalan ke ruang coba" dieksekusi lewat `walk_to` — avatar **berjalan kaki** mengikuti rute A* yang menghindari objek (tidak melayang, tidak menembus rak/meja/dinding), dengan ritme langkah dan jarak berhenti wajar di depan tujuan, lalu menoleh ke objek. Rak kategori selalu ada walau kosong — Virty tetap mengantar user ke sana, tidak menolak hanya karena belum ada produk.
   - **Navigasi halaman:** "buka pesanan saya", "buka profil", "buka halaman voucher", "kembali ke peta" dieksekusi lewat `open_page` (dashboard/orders/voucher/profile/home); masuk toko 3D tetap lewat `visit_store`. Widget Virty tampil di semua halaman utama sehingga percakapan berlanjut setelah berpindah.
   - **Logout:** "saya mau logout"/"keluarkan saya dari akun" = `logout` — sesi Supabase ditutup oleh widget, riwayat chat dibersihkan, user diarahkan ke halaman login. Jangan tertukar dengan `exit_store` (keluar toko) atau `exit_tryon` (keluar ruang coba).
   - **Kendali ruang coba:** saat user di ruang coba (`active_view=tryon`), "lepas jaketnya"/"lepas semua pakaiannya" = `remove_garment` (slot top/bottom/shoes, atau kosongkan untuk lepas semua), "coba/ganti celana itu" = `try_on_product`, "kembali ke toko" = `exit_tryon`. `remove_garment` ditolak backend bila user tidak di ruang coba (`NOT_IN_TRYON`).
2. **Multi-Step Tool Loop di Backend (`POST /api/v1/virty/chat` dan `/chat/stream`):**
   - Terima `{ message, history, attachment?, context: { active_view, active_store_id, user_lat/lng, cart, worn, filters, selected_store_id, selected_product_id } }` + sesi user login. Konteks keranjang/pakaian/filter divalidasi & dibatasi (`normalizeContext`).
   - Riwayat percakapan (maks 20 giliran) diambil dari **memori server** (`virty_messages`, lintas sesi/perangkat) bila aktif; gagal memuat jatuh kembali ke riwayat yang dikirim frontend. Setelah menjawab, giliran user+assistant disimpan kembali (dipangkas ke 60 giliran terbaru per pengguna). Definisi tools hanya menyertakan *Write Tools* bila user terverifikasi memiliki toko. Foto terlampir ikut dikirim sebagai gambar (vision) bila penyedia mendukung.
   - Jalankan loop eksekusi tool (maksimal **8 langkah**, 6 tool per langkah) hingga LLM menghasilkan jawaban teks final.
   - `/chat/stream` mengirim jawaban bertahap lewat SSE (`tool` → `delta` → `done`); frontend jatuh kembali ke `/chat` bila streaming gagal.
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
   - **Kartu Toko di Chat:** Menampilkan gambar, nama, rating, serta 2 tombol aksi cepat: **"Lihat di Peta"** (`flyTo` ke pin toko di MapLibre Dashboard) & **"Kunjungi Toko 3D"** (masuk ke `/simulation/[storeName]`).
   - **Kartu Produk di Chat:** Menampilkan foto, warna swatch, harga/diskon, stok, serta tombol **"Lihat di Rak 3D"** (jika sedang di dalam toko 3D, kamera langsung fokus ke rak kategori produk tersebut).
   - **Sinkronisasi Live 3D:** Ketika Virty mengeksekusi `create_product`, `update_product`, `bulk_update_my_products`, atau `delete_product`, scene Toko Virtual 3D langsung me-refresh rak secara real-time tanpa reload halaman.

---

## 5. UI Floating Virty Companion (`VirtyGaze`), Panduan Panel & Lampiran Foto

1. **Tombol Melayang Kepala Virty (`VirtyGaze`, Pojok Kanan Bawah):**
   - Hadir di **Dashboard**, **Toko Virtual 3D**, **Ruang Coba**, **Pesanan & Voucher**, dan **Profil** (sementara landing page memakai demo interaktif `AskVirty` dengan peluncur mata yang senada).
   - Menampilkan SVG kepala Virty (`VirtyGaze.tsx`, `/images/virty/head-gaze.webp`) yang matanya **melacak kursor saat berada di dekat peluncur**, berkedip lembut, dan disertai pil kaca **"Tanya Virty"** dengan indikator status (*Idle*, *Mendengarkan Mic*, *Memeriksa Database*).
2. **Panel Chat Virty & Panduan Spotlight:**
   - **Header & Panduan:** Dilengkapi avatar kepala Virty, status aktivitas real-time, tombol hapus riwayat, serta tombol **`?`** untuk memutar ulang **Spotlight Tour** di dalam panel chat (`virty-header`, `virty-prompts`, `virty-composer`).
   - **Input Bar Lengkap:**
     - Kolom ketik pesan (`Enter` untuk kirim).
     - **Tombol Mic (Groq Whisper STT, fallback Web Speech API):** Rekam suara → indikator gelombang suara + timer → otomatis transkripsi via `POST /api/v1/virty/stt` → kirim ke Virty.
      - **Tombol Lampirkan Foto (`+ Foto`):** Khusus pemilik toko. **Wajib untuk menambah produk** — contoh: *"Virty, tambahkan kaos lengan pendek ini nama Kaos Batik Senja harga 120 ribu stok 10 ukuran M L XL"* sambil melampirkan foto. Setelah memilih file, **pemotong foto (cropper)** terbuka untuk menggeser/zoom/putar gambar ke bingkai 4:3; hasil potongan itulah yang diproses oleh `extractGarmentImage()` sehingga warna & motifnya langsung tersimpan dan tampil di 3D. Foto asli diunggah ke `product-photos` dan tampil di panel detail produk saat pembeli menekan barang.
   - **Chip Saran Cepat (*Quick Prompts*):**
     - Untuk semua user: *"Cari kemeja di bawah 150rb"*, *"Toko rating tertinggi"*, *"Toko terdekat dariku"*.
     - Tambahan untuk pemilik toko: *"Tambah produk baru"*, *"Cek produk stok menipis"*, *"Beri diskon 10% semua kaos"*.
   - **Badge Transparansi Tool Call (Ringkas & Rapi):** Menampilkan indikator kecil seperti `✓ Mencari di database produk` atau `✓ Memperbarui rak 3D` agar user tahu Virty benar-benar mengeksekusi aksi di database.

---

## 6. Variabel Lingkungan (`.env.example`) & Struktur Modul

```env
# Speech-to-Text utama: Groq Whisper (free tier) — HANYA di sisi Server/Backend
# Bila kosong, frontend memakai Web Speech API browser sebagai fallback.
GROQ_API_KEY=your_groq_api_key_here
GROQ_STT_MODEL=whisper-large-v3-turbo

# LLM Function Calling Provider (OpenAI / Gemini) — HANYA di sisi Server/Backend
AI_PROVIDER=openai
AI_API_KEY=your_openai_api_key_here
AI_MODEL=gpt-4.1-mini

# Opsional geocoding alamat dashboard
NEXT_PUBLIC_MAPBOX_TOKEN=your_optional_mapbox_token_here
```

```text
├── backend/internal/virty/        # Implementasi nyata (Golang)
│   ├── handlers.go               # /status, /history (GET/DELETE), /chat, /chat/stream, /stt
│   ├── stt_groq.go               # Proxy Groq Whisper (whisper-large-v3-turbo) + prompt istilah fashion
│   ├── tools.go                  # Tool baca + tool tulis produk (RBAC owner_id)
│   ├── tools_agent.go            # Tool agen: create_store, add_to_cart, try_on_product, dll.
│   ├── memory.go                 # Riwayat percakapan virty_messages lintas perangkat
│   └── agent.go                  # Agentic loop + ui_actions
└── frontend/src/
    ├── virty/
    │   ├── virty-api.ts          # Client API chat, streaming SSE, konfirmasi & queue aksi
    │   ├── VoiceRecorder.ts      # MediaRecorder + waveform + kirim ke /api/v1/virty/stt
    │   └── WebSpeech.ts          # Fallback STT browser (Web Speech API, lang id-ID)
    └── components/virty/
        ├── VirtyWidget.tsx       # Panel chat, kartu, konfirmasi, panduan spotlight & mikrofon
        ├── VirtyGaze.tsx         # Peluncur kepala Virty dengan mata melacak kursor
        ├── VirtyAvatar.tsx       # Kepala Virty chat & strip langit VirtyFlight (matahari/bulan)
        └── virty-launcher.css    # Gaya peluncur kaca Light/Dark Mode selaras landing page
```

Pemotong foto bersama untuk unggahan produk: `frontend/src/components/ui/ImageCropper.tsx` — bingkai 4:3, geser/zoom/putar, hasil JPEG maks 1600 px; dipakai `ProductStudio` (manual) dan `VirtyWidget` (lewat Virty).

### Checklist Kriteria Selesai (*Definition of Done*):
- [x] User dapat berinteraksi dengan Virty menggunakan **ketikan teks** maupun **suara/mic** yang ditranskripsikan melalui **Groq Speech-to-Text (`whisper-large-v3-turbo`)** via backend proxy aman, dengan fallback **Web Speech API** bila key kosong.
- [x] **Semua user** dapat meminta Virty mencari seluruh informasi proyek dari database (produk, kategori, harga/diskon, warna, ukuran, stok, toko, lokasi spasial terdekat, rating, review, dan ringkasan database).
- [x] **User pemilik toko** dapat menyuruh Virty (via suara atau ketikan) untuk **menambah (wajib lampiran foto + cropper 4:3), mengedit, mengubah massal, dan menghapus produk di tokonya sendiri** dengan validasi keamanan `owner_id` di sisi backend; warna & motif 3D diambil dari foto, bukan input manual.
- [x] User non-pemilik atau pemilik toko lain **ditolak secara aman di backend** bila mencoba mengubah data toko milik orang lain.
- [x] Penambahan atau perubahan produk melalui Virty **langsung memperbarui tampilan objek 3D (`.glb`)** di Toko Virtual 3D secara real-time, hasil pencarian toko terhubung ke peta **MapLibre**, dan panel dilengkapi peluncur **`VirtyGaze`** serta **Spotlight Tour**.
