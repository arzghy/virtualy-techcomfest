-- Kolom tambahan agar tabel stores/products/store_reviews memuat seluruh data
-- prototipe dashboard (frontend/src/dashboard/stores.ts dan
-- frontend/src/store3d/storage.ts) yang sebelumnya tersimpan di localStorage.

BEGIN;

-- Stores -----------------------------------------------------------------------

-- Warna fasad ilustrasi toko saat image_url kosong.
ALTER TABLE public.stores
    ADD COLUMN IF NOT EXISTS facade_color varchar(7) NOT NULL DEFAULT '#2F5D62';

ALTER TABLE public.stores DROP CONSTRAINT IF EXISTS stores_facade_color_hex;
ALTER TABLE public.stores
    ADD CONSTRAINT stores_facade_color_hex CHECK (facade_color ~ '^#[0-9A-Fa-f]{6}$');

COMMENT ON COLUMN public.stores.location IS
'Titik toko WGS84 (SRID 4326). API membaca/menulis sebagai GeoJSON Point dengan urutan [lng, lat].';

-- Products ---------------------------------------------------------------------

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS color_name text,
    ADD COLUMN IF NOT EXISTS texture_mode text NOT NULL DEFAULT 'plain',
    ADD COLUMN IF NOT EXISTS pattern_repeat real;

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_color_name_length;
ALTER TABLE public.products
    ADD CONSTRAINT products_color_name_length
    CHECK (color_name IS NULL OR char_length(btrim(color_name)) BETWEEN 1 AND 60);

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_texture_mode_valid;
ALTER TABLE public.products
    ADD CONSTRAINT products_texture_mode_valid
    CHECK (texture_mode IN ('plain', 'pattern', 'front'));

ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_pattern_repeat_range;
ALTER TABLE public.products
    ADD CONSTRAINT products_pattern_repeat_range
    CHECK (pattern_repeat IS NULL OR (pattern_repeat > 0 AND pattern_repeat <= 50));

-- Diskon produk dibatasi 0-99 persen; harga akhir tidak boleh menjadi nol.
UPDATE public.products SET discount_percent = 99 WHERE discount_percent > 99;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_discount_percent_check;
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_discount_percent_range;
ALTER TABLE public.products
    ADD CONSTRAINT products_discount_percent_range
    CHECK (discount_percent BETWEEN 0 AND 99);

COMMENT ON COLUMN public.products.color_name IS
'Nama warna yang dibaca pembeli, misalnya "Biru royal".';
COMMENT ON COLUMN public.products.texture_mode IS
'Mode tekstur template GLB: plain, pattern (motif berulang), atau front (gambar depan).';
COMMENT ON COLUMN public.products.pattern_repeat IS
'Jumlah pengulangan motif fabric_texture_url pada template GLB.';

CREATE INDEX IF NOT EXISTS products_store_active_created_idx
    ON public.products (store_id, created_at)
    WHERE is_active;

COMMIT;
