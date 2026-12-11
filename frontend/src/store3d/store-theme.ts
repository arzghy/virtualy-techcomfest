/**
 * Tampilan ruang 3D per toko. Setiap lapak bisa memilih preset lalu mengubah
 * warna, lantai, lampu, pemandangan jendela, logo, dan tagline.
 * Bentuk API (snake_case) sama dengan backend/internal/dashboard/theme.go.
 */

export const THEME_PRESET_IDS = ["butik", "sport", "minimalis", "streetwear", "nusantara"] as const;
export const FLOOR_STYLES = ["kayu", "beton", "marmer", "karpet"] as const;
export const LIGHTING_MOODS = ["hangat", "netral", "dingin"] as const;
export const WINDOW_VIEWS = ["alam", "kota"] as const;

export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];
export type FloorStyle = (typeof FLOOR_STYLES)[number];
export type LightingMood = (typeof LIGHTING_MOODS)[number];
export type WindowView = (typeof WINDOW_VIEWS)[number];

export interface StoreTheme {
  preset: ThemePresetId;
  wallColor: string;
  floorStyle: FloorStyle;
  floorColor: string;
  accentColor: string;
  rackColor: string;
  lighting: LightingMood;
  windowView: WindowView;
  /** Data URL PNG/JPEG/WebP atau URL http(s). */
  logoUrl: string | null;
  tagline: string;
}

export const THEME_PRESETS: Record<ThemePresetId, { label: string; description: string; theme: StoreTheme }> = {
  butik: {
    label: "Butik Hangat",
    description: "Kayu terang, lampu hangat, pemandangan danau",
    theme: {
      preset: "butik",
      wallColor: "#F6F3EC",
      floorStyle: "kayu",
      floorColor: "#E2D2B8",
      accentColor: "#4169E1",
      rackColor: "#232629",
      lighting: "hangat",
      windowView: "alam",
      logoUrl: null,
      tagline: "",
    },
  },
  sport: {
    label: "Sport Arena",
    description: "Beton, aksen terang, lampu putih, kota",
    theme: {
      preset: "sport",
      wallColor: "#EEF1F5",
      floorStyle: "beton",
      floorColor: "#A7AFB8",
      accentColor: "#E4572E",
      rackColor: "#1B1F24",
      lighting: "dingin",
      windowView: "kota",
      logoUrl: null,
      tagline: "",
    },
  },
  minimalis: {
    label: "Minimalis",
    description: "Putih bersih, marmer, rak krom",
    theme: {
      preset: "minimalis",
      wallColor: "#FFFFFF",
      floorStyle: "marmer",
      floorColor: "#F2F2EF",
      accentColor: "#1D3557",
      rackColor: "#C9CED6",
      lighting: "netral",
      windowView: "alam",
      logoUrl: null,
      tagline: "",
    },
  },
  streetwear: {
    label: "Streetwear",
    description: "Dinding gelap, beton, aksen kuning",
    theme: {
      preset: "streetwear",
      wallColor: "#2B2F36",
      floorStyle: "beton",
      floorColor: "#6B7078",
      accentColor: "#F2C94C",
      rackColor: "#111315",
      lighting: "netral",
      windowView: "kota",
      logoUrl: null,
      tagline: "",
    },
  },
  nusantara: {
    label: "Nusantara",
    description: "Kayu tua, krem, aksen terakota",
    theme: {
      preset: "nusantara",
      wallColor: "#F3E9D8",
      floorStyle: "kayu",
      floorColor: "#B98C5E",
      accentColor: "#8B3A2B",
      rackColor: "#5A3A22",
      lighting: "hangat",
      windowView: "alam",
      logoUrl: null,
      tagline: "",
    },
  },
};

export const DEFAULT_STORE_THEME: StoreTheme = THEME_PRESETS.butik.theme;

/** Tema awal toko contoh agar tiap lapak terasa berbeda sejak pertama dibuka. */
const SEED_THEMES: Record<string, Partial<StoreTheme> & { preset: ThemePresetId }> = {
  "seed-tenun-dago": { preset: "nusantara", tagline: "Tenun tangan dari Dago" },
  "seed-kemeja-braga": { preset: "butik", tagline: "Kemeja harian sejak di Braga" },
  "seed-rajut-cihampelas": { preset: "minimalis", accentColor: "#6FA8E8", tagline: "Rajutan lembut Cihampelas" },
  "seed-batik-riau": { preset: "nusantara", accentColor: "#1D3557", floorColor: "#8E6A45", tagline: "Batik tulis Riau" },
  "seed-cibaduyut": { preset: "sport", tagline: "Sepatu kulit buatan Cibaduyut" },
  "seed-buahbatu": { preset: "streetwear", accentColor: "#8FCDF3", tagline: "Kain dan potongan kekinian" },
};

const HEX = /^#[0-9A-Fa-f]{6}$/;
const IMAGE_REF = /^(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}|https?:\/\/\S+)$/;

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : fallback;
}

function color(value: unknown, fallback: string): string {
  return typeof value === "string" && HEX.test(value) ? value.toUpperCase() : fallback;
}

export function themeFromPreset(preset: ThemePresetId, keep?: Pick<StoreTheme, "logoUrl" | "tagline">): StoreTheme {
  return { ...THEME_PRESETS[preset].theme, logoUrl: keep?.logoUrl ?? null, tagline: keep?.tagline ?? "" };
}

/** Membaca tema dari API (snake_case) atau localStorage (camelCase). Nilai rusak diganti bawaan preset. */
export function parseStoreTheme(value: unknown): StoreTheme | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const preset = oneOf(raw.preset, THEME_PRESET_IDS, "butik");
  const base = THEME_PRESETS[preset].theme;
  const pick = (snake: string, camel: string) => raw[snake] ?? raw[camel];
  const logo = pick("logo_url", "logoUrl");
  const tagline = pick("tagline", "tagline");
  return {
    preset,
    wallColor: color(pick("wall_color", "wallColor"), base.wallColor),
    floorStyle: oneOf(pick("floor_style", "floorStyle"), FLOOR_STYLES, base.floorStyle),
    floorColor: color(pick("floor_color", "floorColor"), base.floorColor),
    accentColor: color(pick("accent_color", "accentColor"), base.accentColor),
    rackColor: color(pick("rack_color", "rackColor"), base.rackColor),
    lighting: oneOf(pick("lighting", "lighting"), LIGHTING_MOODS, base.lighting),
    windowView: oneOf(pick("window_view", "windowView"), WINDOW_VIEWS, base.windowView),
    logoUrl: typeof logo === "string" && IMAGE_REF.test(logo) ? logo : null,
    tagline: typeof tagline === "string" ? tagline.replace(/\s+/g, " ").trim().slice(0, 60) : "",
  };
}

export function themeToApi(theme: StoreTheme): Record<string, unknown> {
  return {
    preset: theme.preset,
    wall_color: theme.wallColor,
    floor_style: theme.floorStyle,
    floor_color: theme.floorColor,
    accent_color: theme.accentColor,
    rack_color: theme.rackColor,
    lighting: theme.lighting,
    window_view: theme.windowView,
    logo_url: theme.logoUrl,
    tagline: theme.tagline.trim(),
  };
}

/** Tema efektif: milik toko bila ada, lalu tema contoh, lalu bawaan. */
export function resolveStoreTheme(storeId: string | undefined, saved: StoreTheme | null): StoreTheme {
  if (saved) return saved;
  const seed = storeId ? SEED_THEMES[storeId] : undefined;
  if (seed) return { ...THEME_PRESETS[seed.preset].theme, ...seed };
  return DEFAULT_STORE_THEME;
}

function localKey(storeId: string | undefined): string {
  return `virtualy:store:${storeId ?? "simulation"}:theme:v1`;
}

/** Toko lokal (tanpa Go API) dan simulasi contoh menyimpan tema di browser. */
export function loadLocalStoreTheme(storeId: string | undefined): StoreTheme | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoreTheme(JSON.parse(window.localStorage.getItem(localKey(storeId)) ?? "null"));
  } catch {
    return null;
  }
}

export function saveLocalStoreTheme(storeId: string | undefined, theme: StoreTheme | null): { ok: true } | { ok: false; message: string } {
  try {
    if (theme) window.localStorage.setItem(localKey(storeId), JSON.stringify(theme));
    else window.localStorage.removeItem(localKey(storeId));
    return { ok: true };
  } catch {
    return { ok: false, message: "Penyimpanan browser penuh. Kecilkan ukuran logo lalu coba lagi." };
  }
}

/** Warna teks yang terbaca di atas background tertentu. */
export function readableTextColor(background: string): string {
  const value = Number.parseInt(background.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#1D2B53" : "#FFFFFF";
}
