-- Video produk hasil AI (foto asli -> klip pendek). Backend Go membuat video
-- lewat Gemini Omni Flash, browser pemilik toko mengunggahnya ke bucket
-- product-videos, lalu URL publiknya disimpan di products.video_url.

BEGIN;

ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS video_url text;

ALTER TABLE public.products
    DROP CONSTRAINT IF EXISTS products_video_url_shape,
    ADD CONSTRAINT products_video_url_shape
        CHECK (video_url IS NULL OR (video_url LIKE 'https://%' AND char_length(video_url) <= 2048));

COMMENT ON COLUMN public.products.video_url IS
'Klip video produk (MP4) hasil AI dari foto produk; NULL bila belum dibuat.';

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('product-videos', 'product-videos', true, 20971520, ARRAY['video/mp4'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Video publik untuk dibaca; tulis hanya ke folder <auth-user-id>/... milik sendiri.
DROP POLICY IF EXISTS virtualy_product_videos_read ON storage.objects;
CREATE POLICY virtualy_product_videos_read ON storage.objects
FOR SELECT TO anon, authenticated
USING (bucket_id = 'product-videos');

DROP POLICY IF EXISTS virtualy_product_videos_insert ON storage.objects;
CREATE POLICY virtualy_product_videos_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'product-videos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS virtualy_product_videos_update ON storage.objects;
CREATE POLICY virtualy_product_videos_update ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'product-videos' AND (storage.foldername(name))[1] = auth.uid()::text)
WITH CHECK (bucket_id = 'product-videos' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS virtualy_product_videos_delete ON storage.objects;
CREATE POLICY virtualy_product_videos_delete ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'product-videos' AND (storage.foldername(name))[1] = auth.uid()::text);

COMMIT;
