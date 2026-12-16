import {
  CATEGORY_BY_ID,
  type BoutiqueProduct,
  type GarmentAppearance,
  type GarmentCategoryId,
  type GarmentTextureMode,
} from "./catalog";

export const UPLOADED_PRODUCTS_STORAGE_KEY = "virtualy:simulation:uploaded-products:v1";
export const STORE_CLEARED_STORAGE_KEY = "virtualy:simulation:store-cleared:v1";
export const CART_STORAGE_KEY = "virtualy:simulation:cart:v1";
const FITTING_ROOM_RETURN_KEY = "virtualy:boutique:return-from-tryon:v1";
const FITTING_ROOM_RETURN_TTL_MS = 30_000;

/** Tandai bahwa pembeli baru keluar dari ruang coba agar toko memunculkan avatar di depan bilik. */
export function markFittingRoomReturn(slug: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      FITTING_ROOM_RETURN_KEY,
      JSON.stringify({ slug, at: Date.now() }),
    );
  } catch {
    // Abaikan jika sessionStorage dibatasi browser.
  }
}

/** Baca sekali tanda keluar dari ruang coba untuk slug toko tertentu. */
export function consumeFittingRoomReturn(slug: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.sessionStorage.getItem(FITTING_ROOM_RETURN_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.slug !== "string" || typeof parsed.at !== "number") {
      window.sessionStorage.removeItem(FITTING_ROOM_RETURN_KEY);
      return false;
    }
    const fresh = Date.now() - parsed.at <= FITTING_ROOM_RETURN_TTL_MS;
    if (!fresh) {
      window.sessionStorage.removeItem(FITTING_ROOM_RETURN_KEY);
      return false;
    }
    if (parsed.slug !== slug) return false;
    window.sessionStorage.removeItem(FITTING_ROOM_RETURN_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Keranjang tiap toko terpisah agar barang toko lain tidak ikut dibawa ke ruang coba. */
function cartKey(scope?: string): string {
  return scope ? `virtualy:store:${scope}:cart:v1` : CART_STORAGE_KEY;
}

/** Produk milik toko dari dashboard disimpan per `store_id`; tanpa scope memakai simulasi lama. */
function productsKey(scope?: string): string {
  return scope ? `virtualy:store:${scope}:products:v1` : UPLOADED_PRODUCTS_STORAGE_KEY;
}

export type StorageWriteResult =
  | { ok: true }
  | { ok: false; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGarmentCategoryId(value: unknown): value is GarmentCategoryId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CATEGORY_BY_ID, value);
}

function isTextureMode(value: unknown): value is GarmentTextureMode {
  return value === "plain" || value === "pattern" || value === "front";
}

function parseAppearance(value: unknown): GarmentAppearance | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.primaryColor !== "string" ||
    typeof value.secondaryColor !== "string" ||
    !isTextureMode(value.textureMode)
  ) {
    return null;
  }
  const patternTexture =
    value.patternTexture === null || value.patternTexture === undefined
      ? null
      : typeof value.patternTexture === "string"
        ? value.patternTexture
        : null;
  const patternRepeat =
    typeof value.patternRepeat === "number" && Number.isFinite(value.patternRepeat)
      ? value.patternRepeat
      : undefined;

  return {
    primaryColor: value.primaryColor,
    secondaryColor: value.secondaryColor,
    textureMode: value.textureMode,
    patternTexture,
    patternRepeat,
  };
}

export function parseStoredProduct(value: unknown): BoutiqueProduct | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    !value.id.trim() ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    !isGarmentCategoryId(value.category) ||
    typeof value.price !== "number" ||
    !Number.isFinite(value.price) ||
    value.price < 0 ||
    typeof value.stock !== "number" ||
    !Number.isInteger(value.stock) ||
    value.stock < 0 ||
    typeof value.sizes !== "string"
  ) {
    return null;
  }
  const appearance = parseAppearance(value.appearance);
  if (!appearance) return null;

  return {
    id: value.id,
    name: value.name,
    category: value.category,
    price: value.price,
    stock: value.stock,
    sizes: value.sizes,
    discountPercent:
      typeof value.discountPercent === "number" && Number.isFinite(value.discountPercent)
        ? Math.min(99, Math.max(0, value.discountPercent))
        : undefined,
    colorName: typeof value.colorName === "string" && value.colorName.trim() ? value.colorName.trim() : undefined,
    imageUrl: typeof value.imageUrl === "string" && value.imageUrl.trim() ? value.imageUrl.trim() : null,
    appearance,
    isSample: false,
    selectedSize:
      typeof value.selectedSize === "string" && value.selectedSize.trim() ? value.selectedSize.trim().slice(0, 40) : undefined,
  };
}

export function loadStoredProducts(scope?: string): BoutiqueProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(productsKey(scope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const products: BoutiqueProduct[] = [];
    const seenIds = new Set<string>();
    for (const item of parsed) {
      const product = parseStoredProduct(item);
      if (!product || seenIds.has(product.id)) continue;
      seenIds.add(product.id);
      products.push(product);
    }
    return products;
  } catch {
    return [];
  }
}

export function loadStoredCart(scope?: string): BoutiqueProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(cartKey(scope));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const product = parseStoredProduct(item);
      return product ? [product] : [];
    });
  } catch {
    return [];
  }
}

export function saveStoredCart(products: readonly BoutiqueProduct[], scope?: string): StorageWriteResult {
  if (typeof window === "undefined") {
    return { ok: false, message: "Penyimpanan sesi hanya tersedia di browser." };
  }
  try {
    window.sessionStorage.setItem(cartKey(scope), JSON.stringify(products));
    return { ok: true };
  } catch {
    return { ok: false, message: "Keranjang tidak dapat disimpan untuk dibawa ke ruang coba." };
  }
}

export function writeStoredProducts(
  products: readonly BoutiqueProduct[],
  scope?: string,
): StorageWriteResult {
  if (typeof window === "undefined") {
    return { ok: false, message: "Penyimpanan lokal hanya tersedia di browser." };
  }
  try {
    const serializable = products.map((product) => ({ ...product, isSample: false }));
    window.localStorage.setItem(productsKey(scope), JSON.stringify(serializable));
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "Kapasitas penyimpanan browser penuh sehingga produk ini hanya tampil selama sesi aktif.",
    };
  }
}

export function appendStoredProduct(product: BoutiqueProduct, scope?: string): StorageWriteResult {
  const existing = loadStoredProducts(scope).filter((item) => item.id !== product.id);
  return writeStoredProducts([...existing, { ...product, isSample: false }], scope);
}

export function removeStoredProduct(productId: string, scope?: string): void {
  if (typeof window === "undefined") return;
  const remaining = loadStoredProducts(scope).filter((item) => item.id !== productId);
  if (remaining.length === 0) {
    try {
      window.localStorage.removeItem(productsKey(scope));
    } catch {
      // Ignore storage access errors when cleaning up.
    }
    return;
  }
  void writeStoredProducts(remaining, scope);
}

export function isStoreCleared(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORE_CLEARED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setStoreCleared(cleared: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (cleared) {
      window.localStorage.setItem(STORE_CLEARED_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(STORE_CLEARED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors.
  }
}

export function clearStoredSimulation(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(UPLOADED_PRODUCTS_STORAGE_KEY);
    window.localStorage.setItem(STORE_CLEARED_STORAGE_KEY, "1");
  } catch {
    // Ignore storage access errors.
  }
}
