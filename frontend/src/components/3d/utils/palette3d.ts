/** Palet warna 3D low-poly yang diturunkan langsung dari token warna resmi Virtualy (siang & malam). */
export interface Palette3D {
  primary: string;
  navy: string;
  cornflower: string;
  sky: string;
  ice: string;
  white: string;
  warmCanvas: string;
  warmCream: string;
  warmSand: string;
  darkSurface: string;
  darkElevated: string;
  darkBorder: string;
  floor: string;
  plinth: string;
  accentGlow: string;
  ink: string;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
}

export const FLAT_MATERIAL_DEFAULTS = {
  flatShading: true,
  roughness: 0.72,
  metalness: 0.08,
} as const;

const SHARED_BRAND = {
  primary: "#4169E1",
  navy: "#1D3557",
  cornflower: "#6FA8E8",
  sky: "#8FCDF3",
  ice: "#CFEFF2",
  white: "#FFFFFF",
  warmCanvas: "#FAF8F4",
  warmCream: "#F4EFE6",
  warmSand: "#D8C3A5",
  darkSurface: "#12151C",
  darkElevated: "#222733",
  darkBorder: "#2D4666",
} as const;

export function getPalette3D(dark: boolean): Palette3D {
  if (dark) {
    return {
      ...SHARED_BRAND,
      floor: "#181C24",
      plinth: "#222733",
      accentGlow: "#6FA8E8",
      ink: "#F4F8FB",
      ambientColor: "#8FCDF3",
      ambientIntensity: 0.65,
      hemiSky: "#8FCDF3",
      hemiGround: "#12151C",
      hemiIntensity: 0.75,
      keyColor: "#CFEFF2",
      keyIntensity: 1.55,
    };
  }

  return {
    ...SHARED_BRAND,
    floor: "#F4EFE6",
    plinth: "#FAF8F4",
    accentGlow: "#4169E1",
    ink: "#1D3557",
    ambientColor: "#FFFFFF",
    ambientIntensity: 0.78,
    hemiSky: "#CFEFF2",
    hemiGround: "#D8C3A5",
    hemiIntensity: 0.85,
    keyColor: "#FFFFFF",
    keyIntensity: 1.45,
  };
}
