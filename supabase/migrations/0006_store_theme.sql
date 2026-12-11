-- Tampilan ruang 3D per toko (tema, warna, lantai, lampu, jendela, logo).
-- NULL berarti toko memakai tampilan bawaan. Validasi isi ada di backend Go
-- (internal/dashboard/theme.go); constraint di sini hanya menjaga bentuk dan ukuran.

BEGIN;

ALTER TABLE public.stores
    ADD COLUMN IF NOT EXISTS theme jsonb;

ALTER TABLE public.stores
    DROP CONSTRAINT IF EXISTS stores_theme_shape,
    ADD CONSTRAINT stores_theme_shape
        CHECK (theme IS NULL OR (jsonb_typeof(theme) = 'object' AND octet_length(theme::text) <= 2000000));

COMMENT ON COLUMN public.stores.theme IS
'Tema ruang 3D toko: preset, wall_color, floor_style, floor_color, accent_color, rack_color, lighting, window_view, logo_url, tagline.';

COMMIT;
