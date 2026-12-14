import { ApiError, apiBinary, apiRequest, isApiEnabled } from "@/lib/api-client";
import { uploadImage, uploadProductVideo } from "@/lib/upload-image";
import type { BoutiqueProduct } from "./catalog";
import { appendStoredProduct, loadStoredProducts, parseStoredProduct, removeStoredProduct } from "./storage";

/**
 * Sumber data produk butik. Toko dari dashboard memakai Go API bila `NEXT_PUBLIC_API_URL`
 * diisi sehingga produk terlihat oleh semua pembeli; simulasi tamu dan mode tanpa API
 * tetap memakai localStorage.
 */
export function isRemoteStore(storeId?: string): storeId is string {
  return Boolean(storeId) && isApiEnabled();
}

function productsPath(storeId: string): string {
  return `/stores/${encodeURIComponent(storeId)}/products`;
}

function field(payload: unknown, key: string): unknown {
  return typeof payload === "object" && payload !== null ? (payload as Record<string, unknown>)[key] : undefined;
}

export type ProductDraft = Omit<BoutiqueProduct, "id" | "isSample">;

export async function loadProducts(storeId?: string): Promise<BoutiqueProduct[]> {
  if (!isRemoteStore(storeId)) return loadStoredProducts(storeId);
  const raw = field(await apiRequest(productsPath(storeId)), "products");
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    const product = parseStoredProduct(item);
    return product ? [product] : [];
  });
}

/** Menyimpan produk baru ke server dan mengembalikan produk dengan id dari server. */
export async function createRemoteProduct(storeId: string, draft: ProductDraft): Promise<BoutiqueProduct> {
  const patternTexture = draft.appearance.patternTexture
    ? await uploadImage("fabric-textures", draft.appearance.patternTexture)
    : null;
  const payload = await apiRequest(productsPath(storeId), {
    method: "POST",
    auth: true,
    body: {
      name: draft.name,
      category: draft.category,
      price: draft.price,
      stock: draft.stock,
      sizes: draft.sizes,
      discountPercent: draft.discountPercent ?? 0,
      colorName: draft.colorName ?? null,
      imageUrl: draft.imageUrl ?? null,
      appearance: { ...draft.appearance, patternTexture },
    },
  });
  const product = parseStoredProduct(field(payload, "product"));
  if (!product) throw new ApiError("Respons server tidak sesuai format produk.", 502);
  return product;
}

function productVideoPath(storeId: string, productId: string): string {
  return `${productsPath(storeId)}/${encodeURIComponent(productId)}/video`;
}

async function putProductVideo(storeId: string, productId: string, videoUrl: string | null): Promise<BoutiqueProduct> {
  const payload = await apiRequest(productVideoPath(storeId, productId), {
    method: "PUT",
    auth: true,
    body: { videoUrl },
  });
  const product = parseStoredProduct(field(payload, "product"));
  if (!product) throw new ApiError("Respons server tidak sesuai format produk.", 502);
  return product;
}

/**
 * Membuat video AI dari foto produk (khusus pemilik toko): server memanggil model
 * video lalu mengirim MP4, browser mengunggahnya ke Storage, lalu URL-nya disimpan.
 */
export async function generateProductVideo(storeId: string, productId: string, signal?: AbortSignal): Promise<BoutiqueProduct> {
  const video = await apiBinary(`${productVideoPath(storeId, productId)}/generate`, { signal });
  const videoUrl = await uploadProductVideo(video.type ? video : new Blob([video], { type: "video/mp4" }));
  return putProductVideo(storeId, productId, videoUrl);
}

export function removeProductVideo(storeId: string, productId: string): Promise<BoutiqueProduct> {
  return putProductVideo(storeId, productId, null);
}

export function saveLocalProduct(product: BoutiqueProduct, storeId?: string) {
  return appendStoredProduct(product, storeId);
}

export async function deleteProduct(productId: string, storeId?: string): Promise<void> {
  if (!isRemoteStore(storeId)) {
    removeStoredProduct(productId, storeId);
    return;
  }
  await apiRequest(`${productsPath(storeId)}/${encodeURIComponent(productId)}`, { method: "DELETE", auth: true });
}
