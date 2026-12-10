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

function parseStoredProduct(value: unknown): BoutiqueProduct | null {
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
    appearance,
    isSample: false,
  };
}

export function loadStoredProducts(): BoutiqueProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(UPLOADED_PRODUCTS_STORAGE_KEY);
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

export function loadStoredCart(): BoutiqueProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(CART_STORAGE_KEY);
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

export function saveStoredCart(products: readonly BoutiqueProduct[]): StorageWriteResult {
  if (typeof window === "undefined") {
    return { ok: false, message: "Penyimpanan sesi hanya tersedia di browser." };
  }
  try {
    window.sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(products));
    return { ok: true };
  } catch {
    return { ok: false, message: "Keranjang tidak dapat disimpan untuk dibawa ke ruang coba." };
  }
}

function writeStoredProducts(products: readonly BoutiqueProduct[]): StorageWriteResult {
  if (typeof window === "undefined") {
    return { ok: false, message: "Penyimpanan lokal hanya tersedia di browser." };
  }
  try {
    const serializable = products.map((product) => ({ ...product, isSample: false }));
    window.localStorage.setItem(UPLOADED_PRODUCTS_STORAGE_KEY, JSON.stringify(serializable));
    return { ok: true };
  } catch {
    return {
      ok: false,
      message: "Kapasitas penyimpanan browser penuh sehingga produk ini hanya tampil selama sesi aktif.",
    };
  }
}

export function appendStoredProduct(product: BoutiqueProduct): StorageWriteResult {
  const existing = loadStoredProducts().filter((item) => item.id !== product.id);
  return writeStoredProducts([...existing, { ...product, isSample: false }]);
}

export function removeStoredProduct(productId: string): void {
  if (typeof window === "undefined") return;
  const remaining = loadStoredProducts().filter((item) => item.id !== productId);
  if (remaining.length === 0) {
    try {
      window.localStorage.removeItem(UPLOADED_PRODUCTS_STORAGE_KEY);
    } catch {
      // Ignore storage access errors when cleaning up.
    }
    return;
  }
  void writeStoredProducts(remaining);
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
