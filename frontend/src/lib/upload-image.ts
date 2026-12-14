import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { apiRequest, isApiEnabled } from "@/lib/api-client";

export type ImageBucket = "store-images" | "product-photos" | "fabric-textures";

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Sisi terpanjang foto produk setelah dikompresi; cukup untuk panel detail & unggahan. */
const PHOTO_MAX_SIDE = 1600;

/**
 * Membaca File gambar lalu mengecilkannya menjadi data URL JPEG (maks 1600 px)
 * supaya foto produk hemat kuota penyimpanan dan muat di body chat Virty.
 */
export function prepareImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas 2D tidak tersedia di browser ini.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      } catch (reason) {
        reject(reason instanceof Error ? reason : new Error(String(reason)));
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Gambar tidak dapat didekode oleh browser."));
    };
    image.src = url;
  });
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: match[1] });
}

type CloudinarySignature = {
  enabled?: boolean;
  cloud_name?: string;
  api_key?: string;
  timestamp?: number;
  signature?: string;
  folder?: string;
};

// Bila server melaporkan Cloudinary nonaktif, jangan tanya lagi di sesi ini.
let cloudinaryDisabled = false;

/**
 * Unggah langsung ke Cloudinary memakai tanda tangan dari backend (signed
 * upload — API secret tidak pernah sampai ke browser). Mengembalikan null bila
 * Cloudinary tidak aktif; melempar galat bila unggahan aktif tapi gagal.
 */
async function uploadToCloudinary(bucket: ImageBucket, blob: Blob): Promise<string | null> {
  if (cloudinaryDisabled || !isApiEnabled()) return null;
  let sign: CloudinarySignature;
  try {
    sign = (await apiRequest("/uploads/sign", {
      method: "POST",
      auth: true,
      body: { bucket },
    })) as CloudinarySignature;
  } catch {
    // Server tak terjangkau / sesi habis: coba Supabase Storage di bawah.
    return null;
  }
  if (!sign?.enabled || !sign.cloud_name || !sign.api_key || !sign.signature || sign.timestamp === undefined || !sign.folder) {
    cloudinaryDisabled = true;
    return null;
  }
  const form = new FormData();
  form.append("file", blob);
  form.append("api_key", sign.api_key);
  form.append("timestamp", String(sign.timestamp));
  form.append("signature", sign.signature);
  form.append("folder", sign.folder);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${sign.cloud_name}/image/upload`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) throw new Error(`Cloudinary menolak unggahan (HTTP ${response.status}).`);
  const payload = (await response.json().catch(() => null)) as { secure_url?: string } | null;
  if (!payload?.secure_url) throw new Error("Cloudinary tidak mengembalikan URL foto.");
  return payload.secure_url;
}

/**
 * Mengunggah video MP4 produk ke Supabase Storage (bucket `product-videos`,
 * folder `<user-id>/`, sesuai policy migrasi 0010) dan mengembalikan URL publiknya.
 */
export async function uploadProductVideo(video: Blob): Promise<string> {
  if (!hasSupabaseConfig()) throw new Error("Penyimpanan Supabase belum dikonfigurasi.");
  const supabase = createClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) throw new Error("Sesi masuk tidak ditemukan. Masuk ulang lalu coba lagi.");
  const path = `${userId}/${crypto.randomUUID()}.mp4`;
  const { error } = await supabase.storage.from("product-videos").upload(path, video, {
    contentType: "video/mp4",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(`Video gagal diunggah ke penyimpanan: ${error.message}`);
  return supabase.storage.from("product-videos").getPublicUrl(path).data.publicUrl;
}

/**
 * Mengunggah gambar data URL ke penyimpanan cloud dan mengembalikan URL publiknya.
 * Utama: Cloudinary (CDN + optimasi gambar) lewat signed upload backend.
 * Fallback: Supabase Storage di folder milik pengguna (`<user-id>/<uuid>.<ext>`,
 * sesuai policy migrasi 0002) bila Cloudinary nonaktif atau gagal.
 *
 * Tanpa konfigurasi Supabase atau sesi masuk, data URL dikembalikan apa adanya supaya
 * simulasi tamu tetap berjalan. Bila kedua unggahan gagal, galat dilempar agar pengguna
 * tahu fotonya tidak tersimpan di server.
 */
export async function uploadImage(bucket: ImageBucket, image: string): Promise<string> {
  if (!image.startsWith("data:") || !hasSupabaseConfig()) return image;
  const blob = dataUrlToBlob(image);
  if (!blob) return image;

  const supabase = createClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) return image;

  try {
    const cloudUrl = await uploadToCloudinary(bucket, blob);
    if (cloudUrl) return cloudUrl;
  } catch (reason) {
    // Cloudinary gagal (kuota/jaringan): jatuh kembali ke Supabase agar tetap jalan.
    console.warn("Unggahan Cloudinary gagal, memakai Supabase Storage:", reason);
  }

  const path = `${userId}/${crypto.randomUUID()}.${EXTENSION_BY_MIME[blob.type] ?? "png"}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new Error(`Foto gagal diunggah ke penyimpanan: ${error.message}`);
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
