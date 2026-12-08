export const MAX_GARMENT_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_GARMENT_IMAGE_DIMENSION = 4096;
export const MAX_GARMENT_IMAGE_PIXELS = 16_000_000;
export const GARMENT_TEXTURE_SIZE = 512;

export type GarmentExtractionMode = "auto" | "plain" | "pattern" | "front";
export type ResolvedGarmentMode = Exclude<GarmentExtractionMode, "auto">;

export interface GarmentPaletteColor {
  color: string;
  weight: number;
}

export interface GarmentExtractionResult {
  primaryColor: string;
  secondaryColor: string;
  palette: GarmentPaletteColor[];
  requestedMode: GarmentExtractionMode;
  textureMode: ResolvedGarmentMode;
  patternTexture: string | null;
  textureWidth: number | null;
  textureHeight: number | null;
  sourceWidth: number;
  sourceHeight: number;
  backgroundRemoved: boolean;
  foreground: { x: number; y: number; width: number; height: number };
  analysis: { colorDeviation: number; edgeDensity: number };
}

type RGB = [number, number, number];
type Box = { x: number; y: number; width: number; height: number };

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MODES = new Set<GarmentExtractionMode>(["auto", "plain", "pattern", "front"]);
const PROCESSING_MAX_SIDE = 1200;
const SAMPLE_LIMIT = 12_000;

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas 2D tidak tersedia di browser ini.");
  return context;
}

function loadImage(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar tidak dapat didekode oleh browser."));
    image.src = objectUrl;
  });
}

function colorDistance(a: RGB, b: RGB): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function pixelRgb(data: Uint8ClampedArray, pixel: number): RGB {
  const offset = pixel * 4;
  return [data[offset], data[offset + 1], data[offset + 2]];
}

function cornerReferences(data: Uint8ClampedArray, width: number, height: number): RGB[] {
  const size = Math.max(2, Math.floor(Math.min(width, height) / 20));
  const origins = [
    [0, 0],
    [width - size, 0],
    [0, height - size],
    [width - size, height - size],
  ];

  return origins.map(([originX, originY]): RGB => {
    const sum: RGB = [0, 0, 0];
    let count = 0;
    for (let y = originY; y < originY + size; y += 1) {
      for (let x = originX; x < originX + size; x += 1) {
        const offset = (y * width + x) * 4;
        sum[0] += data[offset];
        sum[1] += data[offset + 1];
        sum[2] += data[offset + 2];
        count += 1;
      }
    }
    return [sum[0] / count, sum[1] / count, sum[2] / count];
  });
}

function isolateBackground(image: ImageData): boolean {
  const { data, width, height } = image;
  const pixelCount = width * height;
  let hasTransparency = false;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] < 250) {
      hasTransparency = true;
      if (data[index] <= 16) data[index] = 0;
    }
  }

  const references = cornerReferences(data, width, height);
  const background = new Uint8Array(pixelCount);
  const stack = new Int32Array(pixelCount);
  const seeds = new Set<number>();
  const step = Math.max(1, Math.floor(Math.min(width, height) / 64));
  seeds.add(0);
  seeds.add(width - 1);
  seeds.add((height - 1) * width);
  seeds.add(pixelCount - 1);
  for (let x = 0; x < width; x += step) {
    seeds.add(x);
    seeds.add((height - 1) * width + x);
  }
  for (let y = 0; y < height; y += step) {
    seeds.add(y * width);
    seeds.add(y * width + width - 1);
  }

  for (const seed of seeds) {
    if (background[seed]) continue;
    const seedColor = pixelRgb(data, seed);
    const nearCorner = references.some((reference) => colorDistance(seedColor, reference) <= 68);
    if (!nearCorner) continue;

    let stackSize = 1;
    stack[0] = seed;
    background[seed] = 1;

    const visit = (pixel: number) => {
      if (background[pixel] || data[pixel * 4 + 3] < 250) return;
      if (colorDistance(pixelRgb(data, pixel), seedColor) > 48) return;
      background[pixel] = 1;
      stack[stackSize] = pixel;
      stackSize += 1;
    };

    while (stackSize > 0) {
      stackSize -= 1;
      const pixel = stack[stackSize];
      const x = pixel % width;
      if (x > 0) visit(pixel - 1);
      if (x + 1 < width) visit(pixel + 1);
      if (pixel >= width) visit(pixel - width);
      if (pixel + width < pixelCount) visit(pixel + width);
    }
  }

  let foregroundCount = 0;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (!background[pixel]) foregroundCount += 1;
  }

  // Full-frame fabric close-ups have garment color in every corner. In that case
  // there is no observable background to remove, so retain the complete image.
  if (foregroundCount < pixelCount * 0.01) return false;
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    if (background[pixel]) data[pixel * 4 + 3] = 0;
  }
  return true;
}

function foregroundBox(image: ImageData): Box {
  const { data, width, height } = image;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 4 + 3] <= 24) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) {
    throw new Error("Tidak ada piksel pakaian yang terlihat setelah isolasi latar.");
  }
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function toHex(rgb: RGB): string {
  return `#${rgb
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0"))
    .join("")}`.toUpperCase();
}

function extractColors(image: ImageData): {
  primaryRgb: RGB;
  primaryColor: string;
  secondaryColor: string;
  palette: GarmentPaletteColor[];
} {
  const { data } = image;
  let visibleCount = 0;
  let filteredCount = 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] < 128) continue;
    visibleCount += 1;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    if (Math.max(red, green, blue) >= 18 && Math.min(red, green, blue) <= 248) {
      filteredCount += 1;
    }
  }
  if (!visibleCount) throw new Error("Tidak ada piksel yang dapat digunakan untuk ekstraksi warna.");

  const useFiltered = filteredCount >= Math.max(32, Math.floor(visibleCount / 20));
  const candidateCount = useFiltered ? filteredCount : visibleCount;
  const stride = Math.max(1, Math.ceil(candidateCount / SAMPLE_LIMIT));
  const samples: RGB[] = [];
  let candidateIndex = 0;
  for (let offset = 0; offset < data.length; offset += 4) {
    if (data[offset + 3] < 128) continue;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    if (useFiltered && (Math.max(red, green, blue) < 18 || Math.min(red, green, blue) > 248)) continue;
    if (candidateIndex % stride === 0) samples.push([red, green, blue]);
    candidateIndex += 1;
  }

  const unique = new Set(samples.map(([red, green, blue]) => (red << 16) | (green << 8) | blue));
  const clusterCount = Math.min(3, unique.size);
  const centers: RGB[] = [samples[0].slice() as RGB];
  while (centers.length < clusterCount) {
    let farthest = samples[0];
    let farthestDistance = -1;
    for (const sample of samples) {
      const distance = Math.min(...centers.map((center) => colorDistance(sample, center)));
      if (distance > farthestDistance) {
        farthest = sample;
        farthestDistance = distance;
      }
    }
    centers.push(farthest.slice() as RGB);
  }

  const assignments = new Uint8Array(samples.length);
  for (let iteration = 0; iteration < 12; iteration += 1) {
    let changed = false;
    for (let index = 0; index < samples.length; index += 1) {
      let nearest = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let cluster = 0; cluster < clusterCount; cluster += 1) {
        const distance = colorDistance(samples[index], centers[cluster]);
        if (distance < nearestDistance) {
          nearest = cluster;
          nearestDistance = distance;
        }
      }
      if (assignments[index] !== nearest) changed = true;
      assignments[index] = nearest;
    }

    const sums = Array.from({ length: clusterCount }, () => [0, 0, 0, 0]);
    for (let index = 0; index < samples.length; index += 1) {
      const sum = sums[assignments[index]];
      sum[0] += samples[index][0];
      sum[1] += samples[index][1];
      sum[2] += samples[index][2];
      sum[3] += 1;
    }
    sums.forEach((sum, cluster) => {
      if (!sum[3]) return;
      centers[cluster] = [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3]];
    });
    if (!changed && iteration > 0) break;
  }

  const counts = new Uint32Array(clusterCount);
  for (const assignment of assignments) counts[assignment] += 1;
  const clusters = centers
    .map((rgb, index) => ({ rgb, count: counts[index] }))
    .sort((a, b) => b.count - a.count || toHex(a.rgb).localeCompare(toHex(b.rgb)));
  const primaryRgb = clusters[0].rgb;
  const palette = clusters.map((cluster) => ({
    color: toHex(cluster.rgb),
    weight: Math.round((cluster.count / samples.length) * 10_000) / 10_000,
  }));

  let secondaryRgb = clusters[1]?.rgb ?? primaryRgb.map((channel) => channel * 0.85) as RGB;
  if (
    !clusters[1] ||
    clusters[1].count / samples.length < 0.04 ||
    colorDistance(primaryRgb, secondaryRgb) < 32
  ) {
    secondaryRgb = primaryRgb.map((channel) => channel * 0.85) as RGB;
  }
  return {
    primaryRgb: primaryRgb.map(Math.round) as RGB,
    primaryColor: toHex(primaryRgb),
    secondaryColor: toHex(secondaryRgb),
    palette,
  };
}

function centerCrop(source: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const width = Math.min(box.width, Math.max(16, Math.round(box.width * 0.45)));
  const height = Math.min(box.height, Math.max(16, Math.round(box.height * 0.45)));
  const left = box.x + Math.floor((box.width - width) / 2);
  const top = box.y + Math.floor((box.height - height) / 2);
  const crop = createCanvas(width, height);
  context2d(crop).drawImage(source, left, top, width, height, 0, 0, width, height);
  return crop;
}

function rgbToLab([red, green, blue]: RGB): RGB {
  const linearize = (value: number) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const r = linearize(red);
  const g = linearize(green);
  const b = linearize(blue);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const pivot = (value: number) => (value > 0.008856 ? value ** (1 / 3) : 7.787 * value + 16 / 116);
  x = pivot(x);
  y = pivot(y);
  z = pivot(z);
  return [(116 * y - 16) * 2.55, 500 * (x - y), 200 * (y - z)];
}

function analyzePattern(crop: HTMLCanvasElement, primaryRgb: RGB) {
  const { width, height } = crop;
  const image = context2d(crop).getImageData(0, 0, width, height);
  const { data } = image;
  const sums: RGB = [0, 0, 0];
  const squares: RGB = [0, 0, 0];
  const luminance = new Float32Array(width * height);
  let count = 0;

  for (let pixel = 0; pixel < width * height; pixel += 1) {
    const offset = pixel * 4;
    const alpha = data[offset + 3] / 255;
    luminance[pixel] =
      (data[offset] * alpha + primaryRgb[0] * (1 - alpha)) * 0.2126 +
      (data[offset + 1] * alpha + primaryRgb[1] * (1 - alpha)) * 0.7152 +
      (data[offset + 2] * alpha + primaryRgb[2] * (1 - alpha)) * 0.0722;
    if (data[offset + 3] <= 128) continue;
    const lab = rgbToLab([data[offset], data[offset + 1], data[offset + 2]]);
    for (let channel = 0; channel < 3; channel += 1) {
      sums[channel] += lab[channel];
      squares[channel] += lab[channel] * lab[channel];
    }
    count += 1;
  }
  if (!count) return { colorDeviation: 0, edgeDensity: 0 };

  const deviation = sums.reduce((total, sum, channel) => {
    const mean = sum / count;
    return total + Math.sqrt(Math.max(0, squares[channel] / count - mean * mean));
  }, 0) / 3;
  let strongEdges = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      if (data[pixel * 4 + 3] <= 128) continue;
      if (x + 1 < width && data[(pixel + 1) * 4 + 3] > 128 && Math.abs(luminance[pixel] - luminance[pixel + 1]) > 45) {
        strongEdges += 1;
      }
      if (y + 1 < height && data[(pixel + width) * 4 + 3] > 128 && Math.abs(luminance[pixel] - luminance[pixel + width]) > 45) {
        strongEdges += 1;
      }
    }
  }
  return { colorDeviation: deviation, edgeDensity: strongEdges / count };
}

function seamlessTexture(crop: HTMLCanvasElement, primaryColor: string): string {
  const patch = createCanvas(crop.width, crop.height);
  const patchContext = context2d(patch);
  patchContext.fillStyle = primaryColor;
  patchContext.fillRect(0, 0, patch.width, patch.height);
  patchContext.drawImage(crop, 0, 0);

  const mirrored = createCanvas(crop.width * 2, crop.height * 2);
  const mirrorContext = context2d(mirrored);
  mirrorContext.drawImage(patch, 0, 0);
  mirrorContext.save();
  mirrorContext.translate(crop.width * 2, 0);
  mirrorContext.scale(-1, 1);
  mirrorContext.drawImage(patch, 0, 0);
  mirrorContext.restore();
  mirrorContext.save();
  mirrorContext.translate(0, crop.height * 2);
  mirrorContext.scale(1, -1);
  mirrorContext.drawImage(patch, 0, 0);
  mirrorContext.restore();
  mirrorContext.save();
  mirrorContext.translate(crop.width * 2, crop.height * 2);
  mirrorContext.scale(-1, -1);
  mirrorContext.drawImage(patch, 0, 0);
  mirrorContext.restore();

  const tile = createCanvas(GARMENT_TEXTURE_SIZE, GARMENT_TEXTURE_SIZE);
  const tileContext = context2d(tile);
  tileContext.imageSmoothingEnabled = true;
  tileContext.imageSmoothingQuality = "high";
  tileContext.drawImage(mirrored, 0, 0, tile.width, tile.height);
  return tile.toDataURL("image/png");
}

function frontTexture(source: HTMLCanvasElement, box: Box, primaryColor: string): string {
  const texture = createCanvas(GARMENT_TEXTURE_SIZE, GARMENT_TEXTURE_SIZE);
  const context = context2d(texture);
  context.fillStyle = primaryColor;
  context.fillRect(0, 0, texture.width, texture.height);
  const scale = Math.min(texture.width / box.width, texture.height / box.height);
  const width = box.width * scale;
  const height = box.height * scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    source,
    box.x,
    box.y,
    box.width,
    box.height,
    (texture.width - width) / 2,
    (texture.height - height) / 2,
    width,
    height,
  );
  return texture.toDataURL("image/png");
}

/** Local Canvas fallback with the same response shape as POST /vision/extract-garment. */
export async function extractGarmentImage(
  file: Blob,
  mode: GarmentExtractionMode = "auto",
): Promise<GarmentExtractionResult> {
  if (!MODES.has(mode)) throw new Error("Mode harus auto, plain, pattern, atau front.");
  if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
    throw new Error("Format harus JPEG, PNG, atau WebP.");
  }
  if (!file.size) throw new Error("File gambar kosong.");
  if (file.size > MAX_GARMENT_UPLOAD_BYTES) throw new Error("Ukuran upload melebihi batas 10 MiB.");

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (
      sourceWidth > MAX_GARMENT_IMAGE_DIMENSION ||
      sourceHeight > MAX_GARMENT_IMAGE_DIMENSION ||
      sourceWidth * sourceHeight > MAX_GARMENT_IMAGE_PIXELS
    ) {
      throw new Error("Dimensi gambar melebihi batas 4096px per sisi atau 16 juta piksel.");
    }
    if (sourceWidth < 8 || sourceHeight < 8) throw new Error("Gambar minimal berukuran 8x8 piksel.");

    const scale = Math.min(1, PROCESSING_MAX_SIDE / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const working = createCanvas(width, height);
    const workingContext = context2d(working);
    workingContext.drawImage(image, 0, 0, width, height);
    const workingImage = workingContext.getImageData(0, 0, width, height);
    const backgroundRemoved = isolateBackground(workingImage);
    workingContext.putImageData(workingImage, 0, 0);

    const box = foregroundBox(workingImage);
    const colors = extractColors(workingImage);
    const crop = centerCrop(working, box);
    const analysis = analyzePattern(crop, colors.primaryRgb);
    const textureMode: ResolvedGarmentMode =
      mode === "auto"
        ? analysis.colorDeviation >= 15 || analysis.edgeDensity >= 0.055
          ? "pattern"
          : "plain"
        : mode;
    const patternTexture =
      textureMode === "pattern"
        ? seamlessTexture(crop, colors.primaryColor)
        : textureMode === "front"
          ? frontTexture(working, box, colors.primaryColor)
          : null;

    const originalX = Math.min(sourceWidth - 1, Math.round(box.x / scale));
    const originalY = Math.min(sourceHeight - 1, Math.round(box.y / scale));
    return {
      primaryColor: colors.primaryColor,
      secondaryColor: colors.secondaryColor,
      palette: colors.palette,
      requestedMode: mode,
      textureMode,
      patternTexture,
      textureWidth: patternTexture ? GARMENT_TEXTURE_SIZE : null,
      textureHeight: patternTexture ? GARMENT_TEXTURE_SIZE : null,
      sourceWidth,
      sourceHeight,
      backgroundRemoved,
      foreground: {
        x: originalX,
        y: originalY,
        width: Math.min(sourceWidth - originalX, Math.round(box.width / scale)),
        height: Math.min(sourceHeight - originalY, Math.round(box.height / scale)),
      },
      analysis,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const extractGarment = extractGarmentImage;
