// Definisi tipe data bersama untuk sistem tur panduan interaktif Virtualy.
export type TourPlacement = "center" | "bottom" | "right" | "left" | "top";

export interface TourStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  tip: string;
  selector: string | null;
  mobileSelector?: string;
  placement: TourPlacement;
  padding?: number;
  radius?: number;
  requiresSidebar?: boolean;
  scrollIntoView?: boolean;
}

export interface TourTargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}
