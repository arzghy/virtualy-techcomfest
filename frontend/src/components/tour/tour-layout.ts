// Penghitung posisi kartu panduan dan batas sorotan target di viewport.
import type { TourPlacement, TourStep, TourTargetBox, ViewportSize } from "./types";

export function resolveTourSelector(step: TourStep | undefined, viewportWidth: number): string | null {
  if (!step) return null;
  if (viewportWidth < 1024 && step.mobileSelector) return step.mobileSelector;
  return step.selector;
}

export function measureTourTargetBox(
  step: TourStep | undefined,
  viewport: ViewportSize,
): TourTargetBox | null {
  const selector = resolveTourSelector(step, viewport.width);
  if (!selector || !step) return null;
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  const pad = step.padding ?? 6;
  const top = Math.max(4, rect.top - pad);
  const left = Math.max(4, rect.left - pad);
  return {
    top,
    left,
    width: Math.min(rect.width + pad * 2, Math.max(0, viewport.width - left - 4)),
    height: Math.min(rect.height + pad * 2, Math.max(0, viewport.height - top - 4)),
  };
}

export interface ComputedCardLayout {
  top: number;
  left: number;
  width: number;
  transformOrigin: string;
}

const GAP = 14;
const EDGE_MARGIN = 14;
const EST_HEIGHT = 278;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function candidateForSide(
  side: Exclude<TourPlacement, "center">,
  box: TourTargetBox,
  cardWidth: number,
  cardHeight: number,
) {
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  if (side === "right") {
    return { left: box.left + box.width + GAP, top: centerY - cardHeight / 2, origin: "left center" };
  }
  if (side === "left") {
    return { left: box.left - cardWidth - GAP, top: centerY - cardHeight / 2, origin: "right center" };
  }
  if (side === "bottom") {
    return { left: centerX - cardWidth / 2, top: box.top + box.height + GAP, origin: "top center" };
  }
  return { left: centerX - cardWidth / 2, top: box.top - cardHeight - GAP, origin: "bottom center" };
}

export function computeCardLayout(
  box: TourTargetBox | null,
  viewport: ViewportSize,
  preferred: TourPlacement,
): ComputedCardLayout {
  const cardWidth = Math.min(368, Math.max(264, viewport.width - EDGE_MARGIN * 2));
  const estHeight = viewport.width < 640 ? 256 : EST_HEIGHT;

  if (!box || preferred === "center") {
    return {
      left: Math.round((viewport.width - cardWidth) / 2),
      top: Math.round(clamp((viewport.height - estHeight) / 2, EDGE_MARGIN, viewport.height - estHeight - EDGE_MARGIN)),
      width: cardWidth,
      transformOrigin: "center center",
    };
  }

  if (viewport.width < 640) {
    const mobileWidth = viewport.width - 24;
    const targetMidY = box.top + box.height / 2;
    const top =
      targetMidY < viewport.height * 0.48
        ? clamp(viewport.height - estHeight - 16, EDGE_MARGIN, viewport.height - estHeight - 12)
        : 64;
    return {
      left: 12,
      top: Math.round(top),
      width: mobileWidth,
      transformOrigin: targetMidY < viewport.height * 0.48 ? "bottom center" : "top center",
    };
  }

  const orderMap: Record<Exclude<TourPlacement, "center">, Exclude<TourPlacement, "center">[]> = {
    right: ["right", "bottom", "left", "top"],
    left: ["left", "bottom", "right", "top"],
    bottom: ["bottom", "left", "right", "top"],
    top: ["top", "left", "right", "bottom"],
  };

  for (const side of orderMap[preferred]) {
    const pos = candidateForSide(side, box, cardWidth, estHeight);
    const fitsX = pos.left >= EDGE_MARGIN && pos.left + cardWidth <= viewport.width - EDGE_MARGIN;
    const fitsY = pos.top >= EDGE_MARGIN && pos.top + estHeight <= viewport.height - EDGE_MARGIN;
    if (fitsX && fitsY) {
      return {
        left: Math.round(pos.left),
        top: Math.round(pos.top),
        width: cardWidth,
        transformOrigin: pos.origin,
      };
    }
  }

  const fallback = candidateForSide(preferred, box, cardWidth, estHeight);
  return {
    left: Math.round(clamp(fallback.left, EDGE_MARGIN, viewport.width - cardWidth - EDGE_MARGIN)),
    top: Math.round(clamp(fallback.top, EDGE_MARGIN, viewport.height - estHeight - EDGE_MARGIN)),
    width: cardWidth,
    transformOrigin: fallback.origin,
  };
}
