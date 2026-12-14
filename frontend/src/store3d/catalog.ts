export type GarmentCategoryId =
  | "kaos_pendek"
  | "kaos_panjang"
  | "celana_panjang"
  | "celana_pendek"
  | "sepatu"
  | "rok_panjang"
  | "rok_pendek"
  | "kemeja_pendek"
  | "kemeja_panjang"
  | "jaket";

export type GarmentTextureMode = "plain" | "pattern" | "front";

export interface GarmentAppearance {
  primaryColor: string;
  secondaryColor: string;
  textureMode: GarmentTextureMode;
  patternTexture?: string | null;
  patternRepeat?: number;
}

export interface GarmentCategoryDefinition {
  id: GarmentCategoryId;
  file: string;
  label: string;
  shortLabel: string;
  unit: number;
  sampleName: string;
  sampleColor: string;
  sampleSecondaryColor: string;
  samplePrice: number;
  sampleTexture: GarmentTextureMode;
}

export interface BoutiqueProduct {
  id: string;
  name: string;
  category: GarmentCategoryId;
  price: number;
  stock: number;
  sizes: string;
  appearance: GarmentAppearance;
  /** Persentase diskon 0–99, sesuai kolom `products.discount_percent`. */
  discountPercent?: number;
  /** Nama warna yang dibaca pembeli, sesuai kolom `products.color_name`. */
  colorName?: string;
  /** Foto asli produk unggahan penjual (kolom `products.photo_url`); warna & motif 3D diturunkan darinya. */
  imageUrl?: string | null;
  /** Klip MP4 hasil AI dari foto produk (kolom `products.video_url`). */
  videoUrl?: string | null;
  isSample?: boolean;
  /** Ukuran yang dipilih pembeli; hanya dipakai untuk item di keranjang. */
  selectedSize?: string;
}

/** "S, M, L" -> ["S", "M", "L"]. "Satu ukuran" dan sejenisnya dianggap tanpa pilihan. */
export function parseSizes(sizes: string): string[] {
  const values = sizes
    .split(/[,/;]/)
    .map((size) => size.trim())
    .filter(Boolean);
  if (values.length === 1 && /^(satu ukuran|all ?size|free ?size|-|—)$/i.test(values[0])) return [];
  return Array.from(new Set(values));
}

export interface AssetLoadFailure {
  category: GarmentCategoryId;
  file: string;
  message: string;
}

export interface AssetLoadReport {
  loaded: number;
  failed: AssetLoadFailure[];
}

export const GARMENT_CATEGORIES: readonly GarmentCategoryDefinition[] = [
  {
    id: "kaos_pendek",
    file: "01_kaos_lengan_pendek.glb",
    label: "Kaos lengan pendek",
    shortLabel: "Kaos pendek",
    unit: 1,
    sampleName: "Kaos linen pasir",
    sampleColor: "#D9CDBB",
    sampleSecondaryColor: "#B9AA94",
    samplePrice: 189000,
    sampleTexture: "plain",
  },
  {
    id: "kaos_panjang",
    file: "02_kaos_lengan_panjang.glb",
    label: "Kaos lengan panjang",
    shortLabel: "Kaos panjang",
    unit: 2,
    sampleName: "Kaos garis danau",
    sampleColor: "#8FAEBB",
    sampleSecondaryColor: "#1D3557",
    samplePrice: 239000,
    sampleTexture: "pattern",
  },
  {
    id: "kemeja_pendek",
    file: "08_kemeja_lengan_pendek.glb",
    label: "Kemeja lengan pendek",
    shortLabel: "Kemeja pendek",
    unit: 3,
    sampleName: "Kemeja kotak pagi",
    sampleColor: "#E9E3D7",
    sampleSecondaryColor: "#6FA8E8",
    samplePrice: 329000,
    sampleTexture: "pattern",
  },
  {
    id: "kemeja_panjang",
    file: "09_kemeja_lengan_panjang.glb",
    label: "Kemeja lengan panjang",
    shortLabel: "Kemeja panjang",
    unit: 4,
    sampleName: "Kemeja biru tenun",
    sampleColor: "#6F8EA8",
    sampleSecondaryColor: "#49677F",
    samplePrice: 389000,
    sampleTexture: "plain",
  },
  {
    id: "jaket",
    file: "10_jaket.glb",
    label: "Jaket dan outer",
    shortLabel: "Jaket",
    unit: 5,
    sampleName: "Outer navy pesisir",
    sampleColor: "#1D3557",
    sampleSecondaryColor: "#14263E",
    samplePrice: 579000,
    sampleTexture: "plain",
  },
  {
    id: "celana_panjang",
    file: "03_celana_panjang.glb",
    label: "Celana panjang",
    shortLabel: "Celana panjang",
    unit: 6,
    sampleName: "Chino tanah lembut",
    sampleColor: "#9B8D79",
    sampleSecondaryColor: "#776B5B",
    samplePrice: 359000,
    sampleTexture: "plain",
  },
  {
    id: "rok_panjang",
    file: "06_rok_panjang.glb",
    label: "Rok panjang",
    shortLabel: "Rok panjang",
    unit: 7,
    sampleName: "Rok motif flora",
    sampleColor: "#B8C8B1",
    sampleSecondaryColor: "#F1E9DA",
    samplePrice: 349000,
    sampleTexture: "pattern",
  },
  {
    id: "rok_pendek",
    file: "07_rok_pendek.glb",
    label: "Rok pendek",
    shortLabel: "Rok pendek",
    unit: 8,
    sampleName: "Rok lipit langit",
    sampleColor: "#8FCDF3",
    sampleSecondaryColor: "#669EBD",
    samplePrice: 279000,
    sampleTexture: "plain",
  },
  {
    id: "celana_pendek",
    file: "04_celana_pendek.glb",
    label: "Celana pendek",
    shortLabel: "Celana pendek",
    unit: 9,
    sampleName: "Celana pendek ivory",
    sampleColor: "#E8E1D3",
    sampleSecondaryColor: "#C2B6A2",
    samplePrice: 229000,
    sampleTexture: "plain",
  },
  {
    id: "sepatu",
    file: "05_sepatu.glb",
    label: "Sepatu",
    shortLabel: "Sepatu",
    unit: 10,
    sampleName: "Pumps royal",
    sampleColor: "#4169E1",
    sampleSecondaryColor: "#CFEFF2",
    samplePrice: 459000,
    sampleTexture: "plain",
  },
] as const;

export const CATEGORY_BY_ID = Object.fromEntries(
  GARMENT_CATEGORIES.map((category) => [category.id, category]),
) as Record<GarmentCategoryId, GarmentCategoryDefinition>;

export const DEFAULT_APPEARANCE: GarmentAppearance = {
  primaryColor: "#D9CDBB",
  secondaryColor: "#B9AA94",
  textureMode: "plain",
  patternTexture: null,
  patternRepeat: 2,
};

export function finalPrice(product: Pick<BoutiqueProduct, "price" | "discountPercent">): number {
  const discount = Math.min(99, Math.max(0, product.discountPercent ?? 0));
  return Math.round(product.price * (1 - discount / 100));
}

function toHsl(hex: string): { h: number; s: number; l: number } | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = Number.parseInt(match[1], 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/**
 * Nama warna kain dalam bahasa Indonesia untuk mengisi kolom Warna otomatis.
 * Berbasis rona, saturasi, dan kecerahan agar warna kain yang lembut tidak terbaca abu-abu.
 */
export function describeColor(hex: string): string {
  const hsl = toHsl(hex);
  if (!hsl) return "";
  const { h, s, l } = hsl;
  if (l < 0.14) return "Hitam";
  if (l > 0.93 && s < 0.4) return "Putih";
  if (s < 0.12) return l < 0.35 ? "Abu-abu tua" : l < 0.72 ? "Abu-abu" : "Abu-abu muda";
  if (h < 15 || h >= 345) return l < 0.35 ? "Marun" : l > 0.75 ? "Merah muda" : "Merah";
  if (h < 40) {
    if (s < 0.45 || l < 0.45) return l < 0.5 ? "Cokelat" : l < 0.75 ? "Cokelat muda" : "Krem";
    return "Oranye";
  }
  if (h < 65) return s < 0.45 ? (l > 0.7 ? "Krem" : "Khaki") : "Kuning";
  if (h < 160) {
    if (s < 0.35) return l > 0.6 ? "Hijau sage" : "Hijau zaitun";
    return l < 0.3 ? "Hijau tua" : l > 0.7 ? "Hijau mint" : "Hijau";
  }
  if (h < 195) return "Toska";
  if (h < 250) {
    if (l < 0.3) return "Biru dongker";
    if (s < 0.35) return "Biru keabuan";
    return l > 0.7 ? "Biru muda" : "Biru";
  }
  if (h < 290) return l > 0.7 ? "Lavender" : "Ungu";
  return l > 0.7 ? "Merah muda" : "Ungu kemerahan";
}

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
