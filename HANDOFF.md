# Handoff Virtualy — Catatan Riwayat Fase 0–1 (Arsip)

> **Status Terkini (Desember 2026):** Dokumen di bawah merupakan **catatan historis** dari tanggal 8 Desember 2026 saat proyek menyelesaikan Fase 0 dan Fase 1. Seluruh Fase 0 hingga Fase 8 (Peta MapLibre 3D, Desain Toko 3D, Fitting Room AR & Photo Try-On, Pembayaran Midtrans + Voucher QR, Analitik Penjualan, Virty AI + VirtyGaze, Landing Page 3D final, dan Spotlight Onboarding Tour) **kini sudah terimplementasi**. Untuk dokumentasi sistem dan arsitektur terbaru, rujuk **`README.md`**, **`PRD.md`**, dan **`AGENTS.md`**.

---

Diperbarui 8 Desember 2026, 09.57 WIB (Arsip Fase 0–1). Sumber asli: output perintah yang dijalankan pengguna di PowerShell lokal dan verifikasi browser pada tahap awal pengembangan.

## 1. Status satu paragraf

Fase 0 dan Fase 1 sudah lulus kompilasi dan tes lokal: frontend lulus `typecheck` dan `build` (termasuk setelah seluruh edit Langkah 7), layanan visi lulus 16 tes, 11 GLB terbentuk dan lolos validator, backend Go lulus `build` dan `test`, dan `/simulation` memuat 10 produk tanpa error konsol. Fitur sisa Fase 1 (penyimpanan produk unggahan dan tombol kosongkan toko) sudah ditulis dan terkompilasi, serta tombol kosongkan toko sudah teruji di browser. Yang tersisa: uji unggah foto nyata & kepadatan rak di `/simulation`, serta konfigurasi dan uji live Supabase/Google OAuth.

## 2. Hasil per langkah (dengan bukti)

| Langkah | Status | Bukti output |
|---|---|---|
| 1. Uji terminal | Lulus di PowerShell pengguna | `v26.3.0`, `11.2.0`, `Python 3.10.6`, `go version go1.27.0 windows/amd64` |
| 2. Frontend | Lulus (termasuk pasca-edit Langkah 7) | `tsc --noEmit` tanpa error; `next build` sukses dalam 9.5s, 6 rute (`/`, `/_not-found`, `/auth/callback`, `/dashboard`, `/login`, `/simulation`) |
| 3. Vision | Lulus | `16 passed in 6.41s` |
| 4. Aset GLB | Lulus | 11 file `"valid": true`, `--validate-only` ulang juga lulus |
| 5. Backend | Lulus | `go build ./...` tanpa output; `ok virtualy/backend/internal/auth 0.645s` |
| 6. `/simulation` | Lulus dengan catatan | `10 produk berada di rak`, 10 GLB HTTP 200, 0 error konsol setelah reload |
| 7. Sisa Fase 1 | Ditulis, diuji sebagian | Kosongkan toko dan persistensi kosong teruji; unggah foto belum |

### Perbaikan yang dilakukan selama verifikasi

1. `frontend/src/store3d/DisplayRacks.ts`: dua error TypeScript.
   - `TS2367` (perbandingan `columns === 1` pada tipe `4 | 3`) diselesaikan dengan helper `hangingSlotX(width, column, columns)`.
   - `TS1107` (`continue` di dalam `forEach`) diselesaikan dengan mengganti ke loop `for`.
2. `services/vision/scripts/glb_utils.py`: validator pivot salah menghitung pusat X/Z dari bounding box seluruh pakaian, bukan dari hanger/sol. Akibatnya `08`, `09`, `10` ditolak (`pusat X/Z=(0.000000, 0.010000)` dan `0.016500`) karena kerah, plaket, dan resleting menonjol ke depan. Variabel `hanger_points` dan `sole_points` kini diisi dan dipakai.
3. `backend/go.sum` belum ada (`missing go.sum entry for module providing package github.com/golang-jwt/jwt/v5`). Pulih dengan `go mod tidy`.
4. Port `3000` dan `3001` ditolak (`listen EACCES`) karena masuk rentang excluded Windows `2801`–`3200` (`netsh interface ipv4 show excludedportrange protocol=tcp`). Dev server dijalankan di port `4000`.
5. `boutique.css`: `.navigation-hint` tumpang tindih dengan `.quick-views` (irisan 226,84 px). Dipindah ke `bottom: 78px`; diverifikasi `overlaps: false`.

### Fitur Langkah 7 yang ditambahkan

| File | Isi |
|---|---|
| `frontend/src/store3d/storage.ts` (baru) | Simpan produk unggahan di `virtualy:simulation:uploaded-products:v1`, status toko kosong di `virtualy:simulation:store-cleared:v1`, validasi runtime, penanganan kuota penuh |
| `frontend/src/store3d/BoutiqueEngine.ts` | `loadProductsWithReport`, `restoreUploadedProducts`, `getProductCount` |
| `frontend/src/components/boutique/BoutiqueExperience.tsx` | Tombol Kosongkan toko, pemulihan produk saat mount, sinkron hapus dengan storage, status "Toko sedang kosong" |
| `frontend/src/components/boutique/boutique.css` | `action-button--danger`, z-index HUD, posisi hint, perataan toast |

Hasil uji browser: Kosongkan toko mengubah status ke "Toko sedang kosong", tombol menjadi nonaktif, kondisi bertahan setelah reload, dan Muat contoh memulihkan 10 produk. 0 error konsol, 0 request gagal.

## 3. Yang belum selesai atau belum terbukti

### Fase 1

1. Unggah foto nyata belum diuji: tambah produk, reload, pastikan bertahan, hapus, reload lagi.
2. Kepadatan rak belum diuji live (menambah lebih dari kapasitas awal satu kategori).
3. Klik mouse langsung ke tombol HUD dan posisi tombol tutup toast terbaru perlu dikonfirmasi di browser desktop. Di webview subagent, klik pointer tertangkap viewport 3D, sedangkan `Enter` berfungsi.
4. Kompilasi pertama dev server sempat memunculkan `Uncaught SyntaxError: Invalid or unexpected token` di `_next/static/chunks/app/layout.js:69`; hilang setelah reload. Pantau apakah berulang.
5. Keputusan `rembg`: layanan visi memakai heuristik alpha dan tepi (OpenCV), bukan `rembg` seperti di `AGENTS.md`. Putuskan dipertahankan atau ditambah.

### Fase 0

1. Belum ada `.env` dan `frontend/.env.local`.
2. Migrasi `0001_initial.sql` dan `0002_storage.sql` belum diterapkan ke project Supabase.
3. Google OAuth belum diuji end-to-end (`/login` → `/auth/callback` → `/dashboard`, dan penolakan anonim).
4. Backend belum diuji dengan token Supabase asli pada `GET /api/v1/me`.
5. Paket backend `stores`, `products`, `payments`, `virty` belum ada (memang jatah fase berikutnya).
6. Belum ada commit. `git status --short` menunjukkan seluruh folder masih untracked.

## 4. Urutan kerja berikutnya

1. Jalankan `npm run dev -- -p 4000 -H 127.0.0.1`, uji unggah foto, reload, hapus, reload, serta kepadatan rak (> kapasitas slot awal satu kategori) dan klik mouse tombol HUD.
2. Isi `frontend/.env.local` dan `.env` (ganti `FRONTEND_URL` ke `http://127.0.0.1:4000`).
3. Terapkan migrasi `0001` dan `0002`, aktifkan Google OAuth, daftarkan Redirect URL `http://127.0.0.1:4000/auth/callback`.
4. Uji login Google end-to-end dan `GET /api/v1/me` dengan Bearer token Supabase asli.
5. Commit awal setelah semua di atas lulus.
6. Baru masuk Fase 2.

## 5. Prompt siap tempel untuk sesi baru

```text
Lanjutkan proyek Virtualy di D:\virtualy. Baca PRD.md, AGENTS.md, virtual.md, dashboard.md,
dan HANDOFF.md lebih dulu, lalu periksa kondisi repo saat ini. Jangan percaya ringkasan mana pun
tanpa cek file. Pastikan skills project di .agents/skills/ (frontend-design & threejs-*) dibaca
sesuai kebutuhan tugas.

Konteks terkini:
- Skills frontend-design dan 13 modul threejs-* sudah terpasang di D:\virtualy\.agents\skills\.
- node_modules frontend, backend/go.sum, dan 11 aset GLB di frontend/public/models/ (10 template +
  virty_mascot.glb) sudah terbentuk dan lulus validator.
- pytest services/vision (16 passed) serta go build / go test backend (internal/auth) sudah lulus.
- Fitur Langkah 7 Fase 1 (persistensi localStorage di src/store3d/storage.ts, tombol Kosongkan toko,
  perbaikan overlap HUD dan perataan toast di boutique.css) sudah ditulis, lulus typecheck dan
  next build, serta Kosongkan toko teruji di browser pada http://127.0.0.1:4000/simulation
  (port 2801-3200 diblokir excludedportrange Windows, pakai port 4000).
- Catatan host: bila tool terminal agen masih gagal dengan "Access is denied..", minta pengguna
  menjalankan perintah di PowerShell lokal dan menempelkan output aslinya; jangan pernah mengarang
  output build atau tes.

Tugasmu, berurutan:
1. Uji terminal: node --version; npm --version; python --version; go version; git status --short.
   Kalau gagal di sisi agen, gunakan alur kolaboratif lewat PowerShell pengguna (kutip error apa adanya).
2. Penutupan uji live Fase 1 di /simulation (npm run dev -- -p 4000 -H 127.0.0.1):
   - Uji unggah foto pakaian nyata di Tambah produk -> Pajang di toko virtual -> reload halaman
     (pastikan bertahan dari localStorage) -> Hapus dari rak -> reload lagi (pastikan terhapus).
   - Uji kepadatan rak (> kapasitas slot awal satu kategori) untuk memastikan pakaian merapat dan
     menyesuaikan skala tanpa saling menembus, serta pastikan klik mouse langsung di browser normal.
3. Penutupan Fase 0 (Supabase & Auth live):
   - Siapkan frontend/.env.local dan .env backend (FRONTEND_URL=http://127.0.0.1:4000).
   - Terapkan supabase/migrations/0001_initial.sql dan 0002_storage.sql ke project Supabase,
     aktifkan Google OAuth dengan Redirect URL http://127.0.0.1:4000/auth/callback.
   - Verifikasi login Google end-to-end (/login -> /auth/callback -> /dashboard), proteksi anonim
     /dashboard, dan GET /api/v1/me di backend Go dengan Bearer token Supabase asli.
4. Setelah seluruh kriteria Fase 0 dan Fase 1 lulus (dan di-commit bila diminta), baru mulai
   mengerjakan Fase 2 mengacu pada dashboard.md dan AGENTS.md (Go Spatial API PostGIS + Mapbox GL JS
   Dashboard + Buat Toko & CRUD Produk), mengikuti token desain AGENTS.md tanpa gradient, glow,
   emoji, atau kartu generik.

Aturan kerja: bahasa Indonesia, ragam konsultatif. Setiap klaim hasil harus disertai output
perintah yang benar-benar dijalankan. Kalau sebuah perintah gagal, kutip pesan errornya dan
jelaskan langkah pemulihannya. Jangan mengubah PRD, AGENTS, atau file spesifikasi lain.
```

## 6. Kriteria selesai Fase 0 dan Fase 1

Fase 0:

1. [x] `npm install`, `npm run typecheck`, dan `npm run build` sukses tanpa error TypeScript (termasuk setelah edit Langkah 7).
2. [x] `go build ./...` dan `go test ./...` sukses.
3. [ ] Migrasi `0001` dan `0002` berjalan di Supabase, bucket dan policy terbentuk.
4. [ ] Login Google end-to-end dan `/dashboard` menolak pengguna anonim.
5. [ ] Backend menolak request tanpa Bearer token dan menerima token Supabase valid (baru teruji di unit test).

Fase 1:

1. [x] 11 GLB ada di `frontend/public/models/` dan lolos validator.
2. [x] `pytest` lulus, termasuk kasus alpha dan batas ukuran unggahan.
3. [x] `/simulation` memuat 10 produk contoh tanpa error konsol.
4. [ ] Produk unggahan bisa ditambah, dihapus, dan bertahan setelah reload (kode ada, uji foto nyata belum).
5. [ ] Rak merapat dan menyesuaikan skala tanpa saling menembus (belum diuji live).
6. [x] Tidak ada error saat unmount dan remount `/simulation`.

## 7. Catatan teknis yang sering menjebak

1. PowerShell 5.1 tidak mendukung `&&`. Pakai `;` atau `if ($?) { ... }`.
2. Port `2801`–`3200` dicadangkan Windows di mesin ini. Pakai port `4000`, atau reset dengan `net stop winnat; net start winnat` di PowerShell Admin.
3. `getSupabaseConfig()` melempar error bila variabel Supabase kosong. Build tetap lolos, tetapi login gagal saat runtime.
4. Generator GLB memakai penulis Python murni. Blender dan MCP Blender tidak diperlukan.
5. Validator menghitung seluruh primitive termasuk hardware. Detail dekoratif bisa melewati batas 10.000 triangle (`05_sepatu.glb` sudah 9.976).
6. `catalog.ts` memakai nama file bernomor. Jangan ganti nama di generator tanpa mengubah katalog.
7. `roughness` kain 0,85. Jangan diubah tanpa alasan yang diuji.
8. Executor terminal agen masih gagal dengan `Access is denied..` walau preset izin sudah Turbo. Kemungkinan pemblokiran di tingkat Windows atau antivirus saat Antigravity men-spawn `powershell.exe`.
