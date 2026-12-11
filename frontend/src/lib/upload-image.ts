import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export type ImageBucket = "store-images" | "product-photos" | "fabric-textures";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: match[1] });
}

/**
 * Mengunggah gambar data URL ke Supabase Storage di folder milik pengguna
 * (`<user-id>/<uuid>.<ext>`, sesuai policy migrasi 0002) dan mengembalikan URL publiknya.
 *
 * Tanpa konfigurasi Supabase atau sesi masuk, data URL dikembalikan apa adanya supaya
 * simulasi tamu tetap berjalan. Bila unggahan gagal, galat dilempar agar pengguna tahu
 * fotonya tidak tersimpan di server.
 */
export async function uploadImage(bucket: ImageBucket, image: string): Promise<string> {
  if (!image.startsWith("data:") || !hasSupabaseConfig()) return image;
  const blob = dataUrlToBlob(image);
  if (!blob) return image;

  const supabase = createClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) return image;

  const path = `${userId}/${crypto.randomUUID()}.${EXTENSION_BY_MIME[blob.type] ?? "png"}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(`Foto gagal diunggah ke penyimpanan: ${error.message}`);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
