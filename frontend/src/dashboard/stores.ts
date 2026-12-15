import {
  CATEGORY_BY_ID,
  describeColor,
  type BoutiqueProduct,
  type GarmentCategoryId,
} from "@/store3d/catalog";
import { ApiError, apiRequest, isApiEnabled } from "@/lib/api-client";
import { createSampleAppearance } from "@/store3d/sample-products";
import { loadStoredProducts, writeStoredProducts } from "@/store3d/storage";
import { parseStoreTheme, themeToApi, type StoreTheme } from "@/store3d/store-theme";
import { toGeoPoint, type GeoPoint, type LngLat } from "./spatial";

/**
 * Struktur objek identik dengan respons Go API (`/api/v1/stores`) dan tabel `stores` /
 * `store_reviews` di supabase/migrations. Bila `NEXT_PUBLIC_API_URL` diisi, data dibaca dan
 * ditulis lewat API; tanpa itu dashboard memakai prototipe localStorage di browser.
 */
export interface StoreReview {
  id: string;
  store_id: string;
  user_id: string;
  author_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface StoreRecord {
  id: string;
  owner_id: string;
  name: string;
  /** Data URL foto toko. `null` berarti memakai ilustrasi fasad bawaan. */
  image_url: string | null;
  facade_color: string;
  address: string;
  latitude: number;
  longitude: number;
  location: GeoPoint;
  rating_avg: number;
  rating_count: number;
  reviews: StoreReview[];
  created_at: string;
  /** Desain ruang 3D milik lapak; kosong berarti memakai tema bawaan. */
  theme?: StoreTheme | null;
}

export interface NewStoreInput {
  ownerId: string;
  name: string;
  imageUrl: string | null;
  address: string;
  position: LngLat;
}

const STORES_KEY = "virtualy:dashboard:stores:v1";
const SEEDED_KEY = "virtualy:dashboard:seeded:v1";

export const FACADE_COLORS = ["#2F5D62", "#A0522D", "#B8860B", "#1D3557", "#5B6B3A", "#7A2E3A"] as const;

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseReview(value: unknown): StoreReview | null {
  if (!isRecord(value)) return null;
  const rating = value.rating;
  if (
    typeof value.id !== "string" ||
    typeof value.store_id !== "string" ||
    typeof value.user_id !== "string" ||
    typeof value.author_name !== "string" ||
    typeof rating !== "number" ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    typeof value.comment !== "string" ||
    typeof value.created_at !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    store_id: value.store_id,
    user_id: value.user_id,
    author_name: value.author_name,
    rating,
    comment: value.comment,
    created_at: value.created_at,
  };
}

function parseStore(value: unknown): StoreRecord | null {
  if (!isRecord(value)) return null;
  const { latitude, longitude, rating_avg, rating_count } = value;
  if (
    typeof value.id !== "string" ||
    typeof value.owner_id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.address !== "string" ||
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    typeof rating_avg !== "number" ||
    typeof rating_count !== "number" ||
    typeof value.created_at !== "string"
  ) {
    return null;
  }
  const reviews = Array.isArray(value.reviews)
    ? value.reviews.map(parseReview).filter((review): review is StoreReview => review !== null)
    : [];
  return {
    id: value.id,
    owner_id: value.owner_id,
    name: value.name,
    image_url: typeof value.image_url === "string" ? value.image_url : null,
    facade_color: typeof value.facade_color === "string" ? value.facade_color : FACADE_COLORS[0],
    address: value.address,
    latitude,
    longitude,
    location: toGeoPoint({ lng: longitude, lat: latitude }),
    rating_avg,
    rating_count,
    reviews,
    created_at: value.created_at,
    theme: parseStoreTheme(value.theme),
  };
}

function readStores(): StoreRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(parseStore).filter((store): store is StoreRecord => store !== null);
  } catch {
    return [];
  }
}

function writeStores(stores: readonly StoreRecord[]): void {
  try {
    window.localStorage.setItem(STORES_KEY, JSON.stringify(stores));
  } catch {
    throw new Error("Penyimpanan browser penuh. Gunakan foto toko yang lebih kecil lalu coba lagi.");
  }
}

interface SeedStore {
  id: string;
  name: string;
  address: string;
  position: LngLat;
  facade: string;
  ratingAvg: number;
  ratingCount: number;
  reviews: Array<{ author: string; rating: number; comment: string; daysAgo: number }>;
  products: Array<{
    name: string;
    category: GarmentCategoryId;
    price: number;
    stock: number;
    sizes: string;
    discount?: number;
  }>;
}

const SEED_STORES: SeedStore[] = [
  {
    id: "seed-tenun-dago",
    name: "Tenun Dago",
    address: "Jl. Ir. H. Juanda 142, Dago, Coblong, Bandung",
    position: { lng: 107.61362, lat: -6.88531 },
    facade: "#2F5D62",
    ratingAvg: 4.7,
    ratingCount: 32,
    reviews: [
      { author: "Rani P.", rating: 5, comment: "Kemeja tenunnya adem, jahitan rapi sampai ke kerah.", daysAgo: 3 },
      { author: "Bima S.", rating: 4, comment: "Pilihan rok panjangnya banyak, ukuran agak kecil satu nomor.", daysAgo: 11 },
    ],
    products: [
      { name: "Kemeja tenun Garut", category: "kemeja_panjang", price: 345000, stock: 8, sizes: "M, L, XL" },
      { name: "Rok lilit tenun ikat", category: "rok_panjang", price: 289000, stock: 5, sizes: "S, M, L" },
      { name: "Kaos garis Dago Pakar", category: "kaos_panjang", price: 159000, stock: 14, sizes: "S, M, L, XL", discount: 15 },
    ],
  },
  {
    id: "seed-kemeja-braga",
    name: "Kemeja Braga",
    address: "Jl. Braga 58, Sumur Bandung, Bandung",
    position: { lng: 107.60932, lat: -6.91751 },
    facade: "#A0522D",
    ratingAvg: 4.5,
    ratingCount: 18,
    reviews: [
      { author: "Dewi A.", rating: 5, comment: "Kemeja kotaknya pas untuk kerja, bahannya tidak menerawang.", daysAgo: 6 },
    ],
    products: [
      { name: "Kemeja kotak Braga", category: "kemeja_pendek", price: 229000, stock: 10, sizes: "S, M, L, XL" },
      { name: "Kemeja oxford biru", category: "kemeja_panjang", price: 279000, stock: 6, sizes: "M, L, XL" },
      { name: "Chino ivory", category: "celana_panjang", price: 249000, stock: 9, sizes: "29, 30, 31, 32, 33", discount: 20 },
      { name: "Overshirt drill navy", category: "jaket", price: 389000, stock: 4, sizes: "M, L" },
    ],
  },
  {
    id: "seed-rajut-cihampelas",
    name: "Rajut Cihampelas",
    address: "Jl. Cihampelas 160, Cipaganti, Coblong, Bandung",
    position: { lng: 107.60448, lat: -6.89362 },
    facade: "#B8860B",
    ratingAvg: 4.2,
    ratingCount: 41,
    reviews: [
      { author: "Fikri H.", rating: 4, comment: "Kaosnya tebal, warnanya sama dengan foto.", daysAgo: 2 },
      { author: "Nadia R.", rating: 4, comment: "Jaketnya hangat untuk Lembang, resletingnya kuat.", daysAgo: 20 },
    ],
    products: [
      { name: "Kaos katun pasir", category: "kaos_pendek", price: 99000, stock: 25, sizes: "S, M, L, XL, XXL" },
      { name: "Jaket rajut Lembang", category: "jaket", price: 315000, stock: 7, sizes: "M, L, XL" },
      { name: "Celana pendek linen", category: "celana_pendek", price: 139000, stock: 12, sizes: "S, M, L" },
    ],
  },
  {
    id: "seed-batik-riau",
    name: "Batik Riau 47",
    address: "Jl. L.L.R.E. Martadinata 47, Citarum, Bandung Wetan, Bandung",
    position: { lng: 107.61998, lat: -6.90402 },
    facade: "#7A2E3A",
    ratingAvg: 4.8,
    ratingCount: 57,
    reviews: [
      { author: "Sari W.", rating: 5, comment: "Batik capnya halus, dikirim dengan kemasan kertas yang rapi.", daysAgo: 1 },
    ],
    products: [
      { name: "Kemeja batik Parang", category: "kemeja_panjang", price: 425000, stock: 6, sizes: "M, L, XL, XXL" },
      { name: "Rok batik Mega Mendung", category: "rok_panjang", price: 335000, stock: 4, sizes: "S, M, L" },
      { name: "Kemeja batik Kawung", category: "kemeja_pendek", price: 299000, stock: 9, sizes: "M, L, XL", discount: 10 },
    ],
  },
  {
    id: "seed-cibaduyut",
    name: "Sepatu Cibaduyut Sae",
    address: "Jl. Cibaduyut Raya 21, Bojongloa Kidul, Bandung",
    position: { lng: 107.59451, lat: -6.95853 },
    facade: "#5B6B3A",
    ratingAvg: 4.6,
    ratingCount: 26,
    reviews: [
      { author: "Yoga M.", rating: 5, comment: "Sol jahit, nyaman dipakai seharian.", daysAgo: 8 },
    ],
    products: [
      { name: "Sneakers kanvas royal", category: "sepatu", price: 359000, stock: 11, sizes: "38, 39, 40, 41, 42, 43" },
    ],
  },
  {
    id: "seed-buahbatu",
    name: "Kain Buahbatu",
    address: "Jl. Buah Batu 211, Lengkong, Bandung",
    position: { lng: 107.62897, lat: -6.94198 },
    facade: "#1D3557",
    ratingAvg: 0,
    ratingCount: 0,
    reviews: [],
    products: [],
  },
];

function seedStores(): StoreRecord[] {
  const now = Date.now();
  return SEED_STORES.map((seed, index) => {
    if (seed.products.length > 0 && loadStoredProducts(seed.id).length === 0) {
      const products: BoutiqueProduct[] = seed.products.map((product, productIndex) => ({
        id: `${seed.id}-p${productIndex + 1}`,
        name: product.name,
        category: product.category,
        price: product.price,
        stock: product.stock,
        sizes: product.sizes,
        discountPercent: product.discount ?? 0,
        colorName: describeColor(CATEGORY_BY_ID[product.category].sampleColor),
        appearance: createSampleAppearance(CATEGORY_BY_ID[product.category]),
        isSample: false,
      }));
      writeStoredProducts(products, seed.id);
    }
    return {
      id: seed.id,
      owner_id: "seed",
      name: seed.name,
      image_url: null,
      facade_color: seed.facade,
      address: seed.address,
      latitude: seed.position.lat,
      longitude: seed.position.lng,
      location: toGeoPoint(seed.position),
      rating_avg: seed.ratingAvg,
      rating_count: seed.ratingCount,
      reviews: seed.reviews.map((review, reviewIndex) => ({
        id: `${seed.id}-r${reviewIndex + 1}`,
        store_id: seed.id,
        user_id: "seed",
        author_name: review.author,
        rating: review.rating,
        comment: review.comment,
        created_at: new Date(now - review.daysAgo * 86_400_000).toISOString(),
      })),
      created_at: new Date(now - (60 - index * 7) * 86_400_000).toISOString(),
    };
  });
}

function loadLocalStores(): StoreRecord[] {
  if (typeof window === "undefined") return [];
  const stores = readStores();
  try {
    if (window.localStorage.getItem(SEEDED_KEY) !== "1") {
      const seeded = seedStores().filter((seed) => !stores.some((store) => store.id === seed.id));
      const merged = [...seeded, ...stores];
      writeStores(merged);
      window.localStorage.setItem(SEEDED_KEY, "1");
      return merged;
    }
  } catch {
    // Tanpa akses penyimpanan, dashboard tetap tampil dengan data yang terbaca.
  }
  return stores;
}

/** Slug nama toko untuk URL `/simulation/{slug}`. */
export function storeSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "toko";
}

function createLocalStore(input: NewStoreInput): StoreRecord {
  const stores = readStores();
  const store: StoreRecord = {
    id: createId(),
    owner_id: input.ownerId,
    name: input.name.trim(),
    image_url: input.imageUrl,
    facade_color: FACADE_COLORS[stores.length % FACADE_COLORS.length],
    address: input.address.trim(),
    latitude: input.position.lat,
    longitude: input.position.lng,
    location: toGeoPoint(input.position),
    rating_avg: 0,
    rating_count: 0,
    reviews: [],
    created_at: new Date().toISOString(),
  };
  writeStores([...stores, store]);
  return store;
}

export interface NewReviewInput {
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
}

function addLocalReview(storeId: string, review: NewReviewInput): StoreRecord {
  const stores = readStores();
  const index = stores.findIndex((store) => store.id === storeId);
  if (index === -1) throw new Error("Toko tidak ditemukan.");
  const store = stores[index];
  const rating = Math.min(5, Math.max(1, Math.round(review.rating)));
  const nextCount = store.rating_count + 1;
  const nextAvg = Math.round(((store.rating_avg * store.rating_count + rating) / nextCount) * 100) / 100;
  const updated: StoreRecord = {
    ...store,
    rating_avg: nextAvg,
    rating_count: nextCount,
    reviews: [
      {
        id: createId(),
        store_id: store.id,
        user_id: review.userId,
        author_name: review.authorName,
        rating,
        comment: review.comment.trim(),
        created_at: new Date().toISOString(),
      },
      ...store.reviews,
    ],
  };
  const next = [...stores];
  next[index] = updated;
  writeStores(next);
  return updated;
}

// Go API ---------------------------------------------------------------------------

/** `true` bila dashboard memakai Go API; `false` berarti prototipe localStorage. */
export function isStoreApiEnabled(): boolean {
  return isApiEnabled();
}

function storeFromPayload(payload: unknown): StoreRecord {
  const store = isRecord(payload) ? parseStore(payload.store) : null;
  if (!store) throw new ApiError("Respons server tidak sesuai format toko.", 502);
  return store;
}

/** Semua toko aktif. Dengan API, urutannya sama seperti prototipe: yang terlama lebih dulu. */
export async function loadStores(): Promise<StoreRecord[]> {
  if (!isStoreApiEnabled()) return loadLocalStores();
  const payload = await apiRequest("/stores");
  const raw = isRecord(payload) && Array.isArray(payload.stores) ? payload.stores : [];
  return raw.map(parseStore).filter((store): store is StoreRecord => store !== null);
}

export async function getStoreBySlug(slug: string): Promise<StoreRecord | null> {
  const target = slug.toLowerCase();
  const stores = await loadStores();
  return stores.find((store) => storeSlug(store.name) === target) ?? null;
}

export async function getStore(id: string): Promise<StoreRecord | null> {
  if (!isStoreApiEnabled()) return loadLocalStores().find((store) => store.id === id) ?? null;
  try {
    return storeFromPayload(await apiRequest(`/stores/${encodeURIComponent(id)}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Dengan API, pemilik toko diambil server dari JWT Supabase, bukan dari `input.ownerId`. */
export async function createStore(input: NewStoreInput): Promise<StoreRecord> {
  if (!isStoreApiEnabled()) return createLocalStore(input);
  const payload = await apiRequest("/stores", {
    method: "POST",
    auth: true,
    body: {
      name: input.name.trim(),
      address: input.address.trim(),
      image_url: input.imageUrl,
      location: toGeoPoint(input.position),
    },
  });
  return storeFromPayload(payload);
}

export interface StoreProfileInput {
  name: string;
  /** URL foto, atau `null` untuk kembali ke ilustrasi fasad. */
  imageUrl: string | null;
  facadeColor: string;
  address: string;
  position: LngLat;
}

function updateLocalStore(storeId: string, input: StoreProfileInput): StoreRecord {
  const stores = readStores();
  const index = stores.findIndex((store) => store.id === storeId);
  if (index < 0) throw new ApiError("Toko contoh tidak dapat diubah. Buat toko sendiri lebih dulu.", 404);
  const updated: StoreRecord = {
    ...stores[index],
    name: input.name.trim(),
    image_url: input.imageUrl,
    facade_color: input.facadeColor,
    address: input.address.trim(),
    latitude: input.position.lat,
    longitude: input.position.lng,
    location: toGeoPoint(input.position),
  };
  writeStores(stores.map((store, position) => (position === index ? updated : store)));
  return updated;
}

/** Ubah profil toko. Backend hanya mengizinkan pemilik toko. */
export async function updateStore(storeId: string, input: StoreProfileInput): Promise<StoreRecord> {
  if (!isStoreApiEnabled()) return updateLocalStore(storeId, input);
  const payload = await apiRequest(`/stores/${encodeURIComponent(storeId)}`, {
    method: "PUT",
    auth: true,
    body: {
      name: input.name.trim(),
      // String kosong berarti foto dihapus (lihat StoreUpdateInput.Merge).
      image_url: input.imageUrl ?? "",
      facade_color: input.facadeColor,
      address: input.address.trim(),
      location: toGeoPoint(input.position),
    },
  });
  return storeFromPayload(payload);
}

/** Mengembalikan toko dengan rating dan daftar ulasan terbaru. */
export async function addReview(storeId: string, review: NewReviewInput): Promise<StoreRecord> {
  if (!isStoreApiEnabled()) return addLocalReview(storeId, review);
  const payload = await apiRequest(`/stores/${encodeURIComponent(storeId)}/reviews`, {
    method: "POST",
    auth: true,
    body: { rating: Math.min(5, Math.max(1, Math.round(review.rating))), comment: review.comment.trim() },
  });
  return storeFromPayload(payload);
}

/** Simpan desain 3D lapak ke server. Hanya pemilik toko yang diizinkan backend. */
export async function saveStoreTheme(storeId: string, theme: StoreTheme): Promise<StoreRecord> {
  const payload = await apiRequest(`/stores/${encodeURIComponent(storeId)}/theme`, {
    method: "PUT",
    auth: true,
    body: themeToApi(theme),
  });
  return storeFromPayload(payload);
}

/** Kembalikan lapak ke desain bawaan. */
export async function resetStoreTheme(storeId: string): Promise<StoreRecord> {
  const payload = await apiRequest(`/stores/${encodeURIComponent(storeId)}/theme`, {
    method: "DELETE",
    auth: true,
  });
  return storeFromPayload(payload);
}

export function storeCategories(storeId: string): GarmentCategoryId[] {
  return Array.from(new Set(loadStoredProducts(storeId).map((product) => product.category)));
}

export function storeProductCount(storeId: string): number {
  return loadStoredProducts(storeId).length;
}

/** Kompres foto toko ke 16:9 maksimal 960 px agar muat di localStorage. */
export async function prepareStoreImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Pilih berkas gambar JPG, PNG, atau WebP.");
  if (file.size > 10 * 1024 * 1024) throw new Error("Ukuran foto maksimal 10 MB.");
  const bitmap = await createImageBitmap(file);
  const targetW = 960;
  const targetH = 540;
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Browser tidak dapat memproses gambar.");
  const scale = Math.max(targetW / bitmap.width, targetH / bitmap.height);
  const drawW = bitmap.width * scale;
  const drawH = bitmap.height * scale;
  context.drawImage(bitmap, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.78);
}

export function formatRating(store: Pick<StoreRecord, "rating_avg" | "rating_count">): string {
  if (store.rating_count === 0) return "Belum ada rating";
  return `${store.rating_avg.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (${store.rating_count} ulasan)`;
}

const PENDING_MAP_FOCUS_KEY = "virtualy:dashboard:focus:v1";

export interface PendingMapFocus {
  storeId: string;
  openReview?: boolean;
}

/** Simpan target toko di sessionStorage agar URL /dashboard tetap bersih tanpa ?toko=. */
export function setPendingMapFocus(storeId: string, openReview = false): void {
  if (typeof window === "undefined" || !storeId) return;
  try {
    window.sessionStorage.setItem(
      PENDING_MAP_FOCUS_KEY,
      JSON.stringify({ storeId, openReview } satisfies PendingMapFocus),
    );
  } catch {
    // Penyimpanan sesi diblokir/penuh: navigasi ke /dashboard tetap berjalan.
  }
}

/** Ambil lalu hapus target fokus peta sekali pakai dari sessionStorage. */
export function consumePendingMapFocus(): PendingMapFocus | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_MAP_FOCUS_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_MAP_FOCUS_KEY);
    const parsed = JSON.parse(raw) as Partial<PendingMapFocus> | null;
    if (!parsed || typeof parsed.storeId !== "string" || !parsed.storeId) return null;
    return { storeId: parsed.storeId, openReview: parsed.openReview === true };
  } catch {
    return null;
  }
}
