/**
 * One-Euro Filter (Casiez et al., CHI 2012) untuk meredam jitter landmark
 * tanpa menambah lag saat gerakan cepat. Dipakai per-parameter transform
 * (posisi, skala, rotasi) agar pakaian AR menempel mulus seperti filter TikTok.
 */
export class OneEuroFilter {
  private readonly minCutoff: number;
  private readonly beta: number;
  private readonly dCutoff: number;
  private xPrev: number | null = null;
  private dxPrev = 0;
  private tPrev = 0;

  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  private alpha(cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  /** t dalam detik (monoton naik). */
  filter(x: number, t: number): number {
    if (this.xPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = t;
      return x;
    }
    const dt = Math.max(0.001, t - this.tPrev);
    const dx = (x - this.xPrev) / dt;
    const ad = this.alpha(this.dCutoff, dt);
    const dxHat = ad * dx + (1 - ad) * this.dxPrev;
    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this.alpha(cutoff, dt);
    const xHat = a * x + (1 - a) * this.xPrev;
    this.xPrev = xHat;
    this.dxPrev = dxHat;
    this.tPrev = t;
    return xHat;
  }

  reset(): void {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = 0;
  }
}

export interface TransformFilters {
  x: OneEuroFilter;
  y: OneEuroFilter;
  scale: OneEuroFilter;
  rz: OneEuroFilter;
  ry: OneEuroFilter;
}

export function createTransformFilters(): TransformFilters {
  return {
    x: new OneEuroFilter(1.4, 0.025),
    y: new OneEuroFilter(1.4, 0.025),
    scale: new OneEuroFilter(0.9, 0.01),
    rz: new OneEuroFilter(1.2, 0.015),
    ry: new OneEuroFilter(1.0, 0.012),
  };
}

export function resetTransformFilters(filters: TransformFilters): void {
  for (const filter of Object.values(filters)) filter.reset();
}