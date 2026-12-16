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
  const right = Math.min(viewport.width - 4, rect.right + pad);
  const bottom = Math.min(viewport.height - 4, rect.bottom + pad);
  return {
    top,
    left,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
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
const EST_HEIGHT = 296;
const OVERLAP_BUFFER = 4;

function clamp(value: number, min: number, max: number) {
  return max < min ? min : Math.max(min, Math.min(max, value));
}

function rectsOverlap(
  rect: { left: number; top: number; width: number; height: number },
  target: TourTargetBox,
) {
  return !(
    rect.left + rect.width <= target.left - OVERLAP_BUFFER ||
    rect.left >= target.left + target.width + OVERLAP_BUFFER ||
    rect.top + rect.height <= target.top - OVERLAP_BUFFER ||
    rect.top >= target.top + target.height + OVERLAP_BUFFER
  );
}

function originForAxis(
  side: Exclude<TourPlacement, "center">,
  box: TourTargetBox,
  left: number,
  width: number,
) {
  if (side === "right") return "left center";
  if (side === "left") return "right center";
  const boxCenterX = box.left + box.width / 2;
  const horiz =
    boxCenterX > left + width * 0.66 ? "right" : boxCenterX < left + width * 0.34 ? "left" : "center";
  return `${side === "top" ? "bottom" : "top"} ${horiz}`;
}

function candidateForSide(
  side: Exclude<TourPlacement, "center">,
  box: TourTargetBox,
  cardWidth: number,
  cardHeight: number,
  viewport: ViewportSize,
) {
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  const maxLeft = Math.max(EDGE_MARGIN, viewport.width - cardWidth - EDGE_MARGIN);
  const maxTop = Math.max(EDGE_MARGIN, viewport.height - cardHeight - EDGE_MARGIN);

  if (side === "right") {
    const left = box.left + box.width + GAP;
    const top = clamp(centerY - cardHeight / 2, EDGE_MARGIN, maxTop);
    return { left, top, origin: originForAxis(side, box, left, cardWidth) };
  }
  if (side === "left") {
    const left = box.left - cardWidth - GAP;
    const top = clamp(centerY - cardHeight / 2, EDGE_MARGIN, maxTop);
    return { left, top, origin: originForAxis(side, box, left, cardWidth) };
  }
  const left = clamp(centerX - cardWidth / 2, EDGE_MARGIN, maxLeft);
  if (side === "bottom") {
    return { left, top: box.top + box.height + GAP, origin: originForAxis(side, box, left, cardWidth) };
  }
  return { left, top: box.top - cardHeight - GAP, origin: originForAxis(side, box, left, cardWidth) };
}

function overlapArea(
  rect: { left: number; top: number; width: number; height: number },
  target: TourTargetBox,
) {
  const x = Math.max(0, Math.min(rect.left + rect.width, target.left + target.width) - Math.max(rect.left, target.left));
  const y = Math.max(0, Math.min(rect.top + rect.height, target.top + target.height) - Math.max(rect.top, target.top));
  return x * y;
}

export function computeCardLayout(
  box: TourTargetBox | null,
  viewport: ViewportSize,
  preferred: TourPlacement,
  measuredHeight?: number,
): ComputedCardLayout {
  const cardWidth = Math.min(368, Math.max(264, viewport.width - EDGE_MARGIN * 2));
  const estHeight = Math.min(
    measuredHeight && measuredHeight > 0 ? measuredHeight : viewport.width < 640 ? 276 : EST_HEIGHT,
    Math.max(180, viewport.height - EDGE_MARGIN * 2),
  );
  const maxTop = Math.max(EDGE_MARGIN, viewport.height - estHeight - EDGE_MARGIN);

  if (!box || preferred === "center") {
    return {
      left: Math.round((viewport.width - cardWidth) / 2),
      top: Math.round(clamp((viewport.height - estHeight) / 2, EDGE_MARGIN, maxTop)),
      width: cardWidth,
      transformOrigin: "center center",
    };
  }

  if (viewport.width < 640) {
    const mobileWidth = viewport.width - 24;
    const spaceAbove = box.top - EDGE_MARGIN - GAP;
    const spaceBelow = viewport.height - EDGE_MARGIN - (box.top + box.height + GAP);
    const placeAbove = spaceAbove >= estHeight || (spaceAbove > spaceBelow && spaceBelow < estHeight);
    const top = placeAbove
      ? clamp(box.top - estHeight - GAP, EDGE_MARGIN, maxTop)
      : clamp(box.top + box.height + GAP, EDGE_MARGIN, maxTop);
    return {
      left: 12,
      top: Math.round(top),
      width: mobileWidth,
      transformOrigin: placeAbove ? "bottom center" : "top center",
    };
  }

  const orderMap: Record<Exclude<TourPlacement, "center">, Exclude<TourPlacement, "center">[]> = {
    right: ["right", "bottom", "left", "top"],
    left: ["left", "bottom", "right", "top"],
    bottom: ["bottom", "left", "right", "top"],
    top: ["top", "left", "right", "bottom"],
  };

  for (const side of orderMap[preferred]) {
    const pos = candidateForSide(side, box, cardWidth, estHeight, viewport);
    const fitsX = pos.left >= EDGE_MARGIN && pos.left + cardWidth <= viewport.width - EDGE_MARGIN;
    const fitsY = pos.top >= EDGE_MARGIN && pos.top + estHeight <= viewport.height - EDGE_MARGIN;
    const rect = { left: pos.left, top: pos.top, width: cardWidth, height: estHeight };
    if (fitsX && fitsY && !rectsOverlap(rect, box)) {
      return {
        left: Math.round(pos.left),
        top: Math.round(pos.top),
        width: cardWidth,
        transformOrigin: pos.origin,
      };
    }
  }

  const maxLeft = Math.max(EDGE_MARGIN, viewport.width - cardWidth - EDGE_MARGIN);
  let best = candidateForSide(preferred, box, cardWidth, estHeight, viewport);
  let bestArea = Number.POSITIVE_INFINITY;
  for (const side of orderMap[preferred]) {
    const raw = candidateForSide(side, box, cardWidth, estHeight, viewport);
    const left = clamp(raw.left, EDGE_MARGIN, maxLeft);
    const top = clamp(raw.top, EDGE_MARGIN, maxTop);
    const area = overlapArea({ left, top, width: cardWidth, height: estHeight }, box);
    if (area < bestArea) {
      bestArea = area;
      best = { left, top, origin: originForAxis(side, box, left, cardWidth) };
    }
  }

  return {
    left: Math.round(clamp(best.left, EDGE_MARGIN, maxLeft)),
    top: Math.round(clamp(best.top, EDGE_MARGIN, maxTop)),
    width: cardWidth,
    transformOrigin: best.origin,
  };
}
