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
  isSample?: boolean;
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
    sampleName: "Sneakers royal",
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

export function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}
