import type { TryOnSlot } from "@/fitting/TryOnEngine";
import type { BoutiqueProduct } from "@/store3d/catalog";

export type FittingMode = "photo" | "camera";
export type WornState = Record<TryOnSlot, string | null>;

export const EMPTY_WORN: WornState = { top: null, bottom: null, shoes: null };

export function firstQueryValue(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value || undefined;
  if (Array.isArray(value)) return value[0] || undefined;
  return undefined;
}

export function formatStoreTitle(slug: string): string {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    decoded = slug;
  }
  const name = decoded
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
  return name || "Toko Virtualy";
}

export function buildTryOnHref(
  storeSlug: string,
  mode: FittingMode,
  options?: { storeId?: string; wear?: string; cam?: string; upload?: boolean },
): string {
  const params = new URLSearchParams();
  if (options?.storeId) params.set("toko", options.storeId);
  if (options?.wear) params.set("wear", options.wear);
  if (options?.cam) params.set("cam", options.cam);
  if (options?.upload) params.set("upload", "1");
  const qs = params.toString();
  return `/simulation/${encodeURIComponent(storeSlug)}/tryon/${mode}${qs ? `?${qs}` : ""}`;
}

/** Referensi visual produk untuk try-on AI: foto penjual atau motif kain, lalu fallback warna utama. */
export function garmentReference(product: BoutiqueProduct): string | null {
  if (product.imageUrl?.startsWith("https://")) return product.imageUrl;
  if (product.appearance.patternTexture) return product.appearance.patternTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = product.appearance.primaryColor;
  context.fillRect(0, 0, 256, 256);
  return canvas.toDataURL("image/png");
}
