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
```

Migrasi mengaktifkan PostGIS, membuat tabel/RLS, serta bucket `store-images`, `product-photos`, dan `fabric-textures`. Object dibaca publik, tetapi upload/perubahan/penghapusan hanya untuk user terautentikasi dengan path `<auth-user-id>/<nama-file>`; komponen backend/frontend wajib mengikuti prefix folder tersebut.

## Google OAuth

1. Di Google Cloud Console, aktifkan OAuth Client Web dan tambahkan **Authorized redirect URI**: `${SUPABASE_URL}/auth/v1/callback`.
2. Di **Supabase Dashboard → Authentication → Sign In / Providers → Google**, masukkan Client ID/Secret lalu aktifkan provider.
3. Di **Authentication → URL Configuration**, isi Site URL dengan `${FRONTEND_URL}` dan tambahkan `${FRONTEND_URL}/auth/callback` ke Redirect URLs. Untuk lokal, gunakan `http://localhost:3000`.
4. Backend menerima access token Supabase melalui `Authorization: Bearer <token>`. HS256 memakai `SUPABASE_JWT_SECRET`; RS256/ES256 memakai JWKS tanpa konfigurasi tambahan.
