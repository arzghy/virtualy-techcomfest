BEGIN;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('store-images', 'store-images', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('product-photos', 'product-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('fabric-textures', 'fabric-textures', true, 5242880, ARRAY['image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Product/store imagery is public; writes require <auth-user-id>/... paths.
DROP POLICY IF EXISTS virtualy_public_images_read ON storage.objects;
CREATE POLICY virtualy_public_images_read ON storage.objects
FOR SELECT TO anon, authenticated
USING (bucket_id IN ('store-images', 'product-photos', 'fabric-textures'));

DROP POLICY IF EXISTS virtualy_own_folder_insert ON storage.objects;
CREATE POLICY virtualy_own_folder_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id IN ('store-images', 'product-photos', 'fabric-textures')
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS virtualy_own_folder_update ON storage.objects;
CREATE POLICY virtualy_own_folder_update ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id IN ('store-images', 'product-photos', 'fabric-textures')
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id IN ('store-images', 'product-photos', 'fabric-textures')
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS virtualy_own_folder_delete ON storage.objects;
CREATE POLICY virtualy_own_folder_delete ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id IN ('store-images', 'product-photos', 'fabric-textures')
    AND (storage.foldername(name))[1] = auth.uid()::text
);

COMMIT;
