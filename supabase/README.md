# Setup Supabase Virtualy

## Migrasi

Jalankan dari root repository dengan Supabase CLI yang sudah login:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Alternatif melalui koneksi database langsung (bukan pooler transaction mode):

```bash
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0001_initial.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0002_storage.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0003_dashboard_api.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0004_payment_snap.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0005_order_pickup_contact.sql
psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/0006_store_theme.sql
```

`0003_dashboard_api.sql` menambah kolom yang dipakai API dashboard Go: `stores.facade_color`, `products.color_name`, `products.texture_mode`, `products.pattern_repeat`, serta membatasi `products.discount_percent` pada 0-99.

## API dashboard (Go)

Isi `DATABASE_URL` di `backend/.env` lalu jalankan `go run ./cmd/server` dari folder `backend`. Frontend memakai API ini bila `NEXT_PUBLIC_API_URL` diisi; bila kosong, dashboard tetap memakai prototipe localStorage.

| Method | Path | Auth |
|---|---|---|
| GET | `/api/v1/stores?lat=&lng=&radius_m=&limit=` | publik; dengan `lat`/`lng` hanya toko dalam radius (`ST_DWithin`, default 10 km) diurutkan dari terdekat (`ST_Distance`, `distance_m`) |
| POST | `/api/v1/stores` | JWT; body `{name, address, image_url, facade_color, location: {"type":"Point","coordinates":[lng, lat]}}` |
| GET | `/api/v1/stores/{id}` | publik |
| GET / POST | `/api/v1/stores/{id}/products` | GET publik, POST hanya pemilik toko |
| GET / PUT / DELETE | `/api/v1/stores/{id}/products/{productId}` | GET publik, PUT/DELETE hanya pemilik toko (DELETE menonaktifkan produk) |
| GET / POST | `/api/v1/stores/{id}/reviews` | GET publik, POST JWT (satu ulasan per pengguna per toko, pemilik tidak dapat mengulas tokonya) |

Integration test PostGIS berjalan bila `TEST_DATABASE_URL` berisi koneksi admin PostgreSQL yang memiliki ekstensi PostGIS; test membuat dan menghapus database sementaranya sendiri:

```bash
cd backend
TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres?sslmode=disable go test ./...
```

Migrasi mengaktifkan PostGIS, membuat tabel/RLS, serta bucket `store-images`, `product-photos`, dan `fabric-textures`. Object dibaca publik, tetapi upload/perubahan/penghapusan hanya untuk user terautentikasi dengan path `<auth-user-id>/<nama-file>`; komponen backend/frontend wajib mengikuti prefix folder tersebut.

## Google OAuth

1. Di Google Cloud Console, aktifkan OAuth Client Web dan tambahkan **Authorized redirect URI**: `${SUPABASE_URL}/auth/v1/callback`.
2. Di **Supabase Dashboard → Authentication → Sign In / Providers → Google**, masukkan Client ID/Secret lalu aktifkan provider.
3. Di **Authentication → URL Configuration**, isi Site URL dengan `${FRONTEND_URL}` dan tambahkan `${FRONTEND_URL}/auth/callback` ke Redirect URLs. Untuk lokal, gunakan `http://localhost:3000`.
4. Backend menerima access token Supabase melalui `Authorization: Bearer <token>`. HS256 memakai `SUPABASE_JWT_SECRET`; RS256/ES256 memakai JWKS tanpa konfigurasi tambahan.

`0004_payment_snap.sql` menyimpan token Snap Midtrans pada `orders` agar pembeli bisa melanjutkan pembayaran, dan menambah indeks kode voucher.

`0005_order_pickup_contact.sql` menambah data penerima pesanan ambil di toko: `recipient_name`, `recipient_phone` (format `62…` untuk WhatsApp), `buyer_note`, dan `fulfillment` (`pickup`).

`0006_store_theme.sql` menambah `stores.theme` (jsonb) untuk tampilan ruang 3D per toko: preset, warna dinding/lantai/aksen/rak, jenis lantai, suasana lampu, pemandangan jendela, logo, dan tagline. Diubah pemilik toko lewat `PUT /api/v1/stores/{id}/theme`.
