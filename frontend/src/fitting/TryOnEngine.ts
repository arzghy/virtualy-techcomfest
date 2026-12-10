import * as THREE from "three";
import type { MPMask, NormalizedLandmark, PoseLandmarker } from "@mediapipe/tasks-vision";
import { GarmentLoader, type GarmentInstance } from "@/store3d/GarmentLoader";
import type { BoutiqueProduct, GarmentCategoryId } from "@/store3d/catalog";
import {
  createTransformFilters,
  resetTransformFilters,
  type TransformFilters,
} from "./OneEuroFilter";

export type TryOnSlot = "top" | "bottom" | "shoes";
export const TRY_ON_SLOTS: readonly TryOnSlot[] = ["top", "bottom", "shoes"];

const TOP_CATEGORIES = new Set<GarmentCategoryId>([
  "kaos_pendek",
  "kaos_panjang",
  "kemeja_pendek",
  "kemeja_panjang",
  "jaket",
]);

export function slotForCategory(category: GarmentCategoryId): TryOnSlot {
  if (category === "sepatu") return "shoes";
  return TOP_CATEGORIES.has(category) ? "top" : "bottom";
}

export const SLOT_LABEL: Record<TryOnSlot, string> = {
  top: "Atasan",
  bottom: "Bawahan",
  shoes: "Sepatu",
};

interface GarmentPart {
  object: THREE.Object3D;
  filters: TransformFilters;
}

interface WornGarment {
  productId: string;
  instance: GarmentInstance;
  parts: GarmentPart[];
  /** Panjang template (meter) dari garis anchor (bahu/pinggul) ke ujung bawah pakaian. */
  templateLength: number;
}

interface PlacementTarget {
  x: number;
  y: number;
  scale: number;
  rz: number;
  ry: number;
}

interface Point2 {
  x: number;
  y: number;
}

export interface TryOnEngineCallbacks {
  onHint: (hint: string | null) => void;
  onTrackerError?: (message: string) => void;
  onGarmentError?: (message: string) => void;
}

const VISIBILITY_MIN = 0.5;
const SLOT_DEPTH: Record<TryOnSlot, number> = { top: 60, bottom: 30, shoes: 45 };

// Metrik template .glb (meter, pivot ujung hanger di origin, pakaian menggantung ke -Y).
const TOP_SHOULDER_Y = -0.36;
const TOP_CHEST_SPAN = 0.45;
const JACKET_CHEST_SPAN = 0.49;
const BOTTOM_ANCHOR_Y = -0.33;
const BOTTOM_HIP_SPAN = 0.39;
const SHOE_LENGTH = 0.288;
const SHOE_CENTER_X = 0.075;

function visibility(landmark: NormalizedLandmark | undefined): number {
  return landmark?.visibility ?? 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Overlay AR Three.js di atas <video> cermin. Memakai template .glb dan
 * pipeline warna/motif yang sama dengan rak toko (GarmentLoader), hanger
 * disembunyikan, dan transform pakaian dihitung dari landmark MediaPipe
 * lalu dihaluskan dengan One-Euro Filter. Semua diproses lokal di browser.
 */
export class TryOnEngine {
  private readonly container: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly callbacks: TryOnEngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
  private readonly loader = new GarmentLoader();
  private readonly hemisphere = new THREE.HemisphereLight("#FFFFFF", "#5A6472", 1.0);
  private readonly keyLight = new THREE.DirectionalLight("#FFFFFF", 1.6);
  private readonly resizeObserver: ResizeObserver;
  private readonly lumaCanvas = document.createElement("canvas");
  private readonly lumaContext: CanvasRenderingContext2D | null;
  private readonly maskUv = new THREE.Vector4(1, 1, 0, 0);
  private readonly maskResolution = new THREE.Vector2(1, 1);
  private readonly maskUniform: { value: THREE.Texture | null } = { value: null };
  private readonly maskUvUniform = { value: this.maskUv };
  private readonly maskResolutionUniform = { value: this.maskResolution };
  private readonly maskEnabledUniform = { value: 0 };
  private maskTexture: THREE.DataTexture | null = null;

  private tracker: PoseLandmarker | null = null;
  private worn = new Map<TryOnSlot, WornGarment>();
  private slotTokens: Record<TryOnSlot, number> = { top: 0, bottom: 0, shoes: 0 };
  private mirrored = true;
  private running = false;
  private disposed = false;
  private raf = 0;
  private width = 1;
  private height = 1;
  private lastVideoTime = -1;
  private lastLandmarks: NormalizedLandmark[] | null = null;
  private lastLumaAt = 0;
  private targetHemi = 1.0;
  private targetKey = 1.6;
  private lastHint: string | null = null;

  constructor(container: HTMLElement, video: HTMLVideoElement, callbacks: TryOnEngineCallbacks) {
    this.container = container;
    this.video = video;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const canvas = this.renderer.domElement;
    canvas.style.position = "absolute";
    canvas.style.inset = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.setAttribute("aria-hidden", "true");
    container.appendChild(canvas);

    this.scene.add(this.hemisphere);
    this.keyLight.position.set(220, 420, 600);
    this.scene.add(this.keyLight);

    this.lumaCanvas.width = 32;
    this.lumaCanvas.height = 18;
    this.lumaContext = this.lumaCanvas.getContext("2d", { willReadFrequently: true });

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();
  }

  setTracker(tracker: PoseLandmarker | null): void {
    this.tracker = tracker;
    this.lastVideoTime = -1;
    this.lastLandmarks = null;
    if (!tracker) this.maskEnabledUniform.value = 0;
  }

  setMirrored(mirrored: boolean): void {
    this.mirrored = mirrored;
  }

  async setGarment(slot: TryOnSlot, product: BoutiqueProduct | null): Promise<void> {
    if (this.disposed) return;
    const current = this.worn.get(slot);
    if (current && product && current.productId === product.id) return;

    const token = ++this.slotTokens[slot];
    if (current) {
      current.instance.dispose();
      this.worn.delete(slot);
    }
    if (!product) return;

    let instance: GarmentInstance;
    try {
      instance = await this.loader.create(product.category, product.appearance);
    } catch (reason: unknown) {
      // Loader bisa dibersihkan saat pindah halaman; jangan jadi unhandled rejection.
      if (this.disposed || token !== this.slotTokens[slot]) return;
      this.callbacks.onGarmentError?.(
        reason instanceof Error ? reason.message : "Model pakaian gagal dimuat.",
      );
      return;
    }
    if (this.disposed || token !== this.slotTokens[slot]) {
      instance.dispose();
      return;
    }

    instance.object.traverse((object) => {
      if (object.name.toLowerCase().startsWith("hanger")) object.visible = false;
      if (object instanceof THREE.Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) this.applyBodyMask(material);
      }
    });

    // Ukur panjang template dari garis anchor ke ujung bawah (tanpa hanger),
    // agar skala pakaian bisa mengikuti panjang torso/kaki user, bukan hanya lebar.
    let templateLength = 0;
    if (slot !== "shoes") {
      instance.object.updateMatrixWorld(true);
      const bounds = new THREE.Box3();
      instance.object.traverse((object) => {
        if (
          object instanceof THREE.Mesh &&
          object.visible &&
          !object.name.toLowerCase().startsWith("hanger")
        ) {
          bounds.expandByObject(object);
        }
      });
      const anchorY = slot === "top" ? TOP_SHOULDER_Y : BOTTOM_ANCHOR_Y;
      if (!bounds.isEmpty()) templateLength = Math.max(0.05, anchorY - bounds.min.y);
    }

    const parts: GarmentPart[] = [];
    if (slot === "shoes") {
      const root = instance.object;
      root.updateMatrixWorld(true);
      const left = new THREE.Group();
      left.name = "tryon-shoe-left";
      left.position.set(-SHOE_CENTER_X, 0, 0);
      const right = new THREE.Group();
      right.name = "tryon-shoe-right";
      right.position.set(SHOE_CENTER_X, 0, 0);
      root.add(left, right);
      const meshes: THREE.Mesh[] = [];
      root.traverse((object) => {
        if (object instanceof THREE.Mesh) meshes.push(object);
      });
      for (const mesh of meshes) {
        if (mesh.name.includes("_left")) left.attach(mesh);
        else if (mesh.name.includes("_right")) right.attach(mesh);
      }
      parts.push(
        { object: left, filters: createTransformFilters() },
        { object: right, filters: createTransformFilters() },
      );
    } else {
      parts.push({ object: instance.object, filters: createTransformFilters() });
    }

    for (const part of parts) {
      part.object.visible = false;
      part.object.position.z = SLOT_DEPTH[slot];
    }
    this.scene.add(instance.object);
    this.worn.set(slot, { productId: product.id, instance, parts, templateLength });
  }

  start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.raf = requestAnimationFrame(this.tick);
  }

  pause(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Gabungkan frame video (mirrored) + overlay 3D menjadi PNG data URL. */
  snapshot(): string | null {
    if (this.disposed || this.video.readyState < 2 || this.video.videoWidth === 0) return null;
    this.renderer.render(this.scene, this.camera);

    const ratio = this.renderer.getPixelRatio();
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(this.width * ratio));
    canvas.height = Math.max(1, Math.round(this.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return null;

    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const cover = Math.max(this.width / vw, this.height / vh);
    const ox = (this.width - vw * cover) / 2;
    const oy = (this.height - vh * cover) / 2;

    context.save();
    if (this.mirrored) {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      this.video,
      ox * ratio,
      oy * ratio,
      vw * cover * ratio,
      vh * cover * ratio,
    );
    context.restore();
    context.drawImage(this.renderer.domElement, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pause();
    this.resizeObserver.disconnect();
    for (const garment of this.worn.values()) garment.instance.dispose();
    this.worn.clear();
    this.loader.dispose();
    this.maskTexture?.dispose();
    this.maskTexture = null;
    this.maskUniform.value = null;
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.tracker = null;
  }

  private readonly resize = (): void => {
    if (this.disposed) return;
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(this.width, this.height, false);
    const ratio = this.renderer.getPixelRatio();
    this.maskResolution.set(this.width * ratio, this.height * ratio);
    this.camera.left = 0;
    this.camera.right = this.width;
    this.camera.top = this.height;
    this.camera.bottom = 0;
    this.camera.updateProjectionMatrix();
  };

  private readonly tick = (): void => {
    if (!this.running || this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const now = performance.now();

    if (this.tracker && this.video.readyState >= 2 && this.video.videoWidth > 0) {
      if (this.video.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.video.currentTime;
        try {
          const result = this.tracker.detectForVideo(this.video, now);
          this.lastLandmarks = result.landmarks[0] ?? null;
          this.updateBodyMask(result.segmentationMasks?.[0] ?? null);
        } catch (reason: unknown) {
          this.tracker = null;
          this.lastLandmarks = null;
          this.maskEnabledUniform.value = 0;
          this.callbacks.onTrackerError?.(
            reason instanceof Error ? reason.message : "Pelacak tubuh berhenti bekerja.",
          );
        }
      }
    }

    this.updateGarments(this.lastLandmarks, now / 1000);
    this.updateLighting(now);
    this.renderer.render(this.scene, this.camera);
  };

  private updateGarments(landmarks: NormalizedLandmark[] | null, t: number): void {
    if (this.worn.size === 0) {
      this.emitHint(null);
      return;
    }

    const vw = this.video.videoWidth || 1280;
    const vh = this.video.videoHeight || 720;
    const cover = Math.max(this.width / vw, this.height / vh);
    const ox = (this.width - vw * cover) / 2;
    const oy = (this.height - vh * cover) / 2;
    // Peta UV layar -> koordinat frame video untuk sampling mask tubuh.
    this.maskUv.set(
      (this.mirrored ? -this.width : this.width) / (vw * cover),
      -this.height / (vh * cover),
      this.mirrored ? (ox + vw * cover) / (vw * cover) : -ox / (vw * cover),
      (this.height - oy) / (vh * cover),
    );
    const toPx = (landmark: NormalizedLandmark): Point2 => ({
      x: ox + (this.mirrored ? 1 - landmark.x : landmark.x) * vw * cover,
      y: this.height - (oy + landmark.y * vh * cover),
    });

    let hint: string | null = null;
    if (!landmarks) {
      hint = "Berdiri di tengah bingkai agar tubuh Anda terdeteksi.";
    }

    for (const slot of TRY_ON_SLOTS) {
      const garment = this.worn.get(slot);
      if (!garment) continue;
      const category = garment.instance.category;

      if (slot === "shoes") {
        const left = landmarks ? this.shoeTarget(landmarks, toPx, 27, 29, 31) : null;
        const right = landmarks ? this.shoeTarget(landmarks, toPx, 28, 30, 32) : null;
        this.applyTarget(garment.parts[0], left, t, SLOT_DEPTH.shoes);
        this.applyTarget(garment.parts[1], right, t, SLOT_DEPTH.shoes);
        if (!hint && (!left || !right)) {
          hint = "Mundur sedikit atau arahkan kamera ke bawah agar kaki terlihat.";
        }
        continue;
      }

      const target = landmarks
        ? slot === "top"
          ? this.topTarget(landmarks, toPx, category, garment.templateLength)
          : this.bottomTarget(landmarks, toPx, category, garment.templateLength)
        : null;
      this.applyTarget(garment.parts[0], target, t, SLOT_DEPTH[slot]);
      if (!hint && !target) {
        hint =
          slot === "top"
            ? "Posisikan bahu & dada di tengah cermin."
            : "Mundur 1–2 langkah agar pinggul terlihat di cermin.";
      }
    }

    this.emitHint(hint);
  }

  private topTarget(
    landmarks: NormalizedLandmark[],
    toPx: (landmark: NormalizedLandmark) => Point2,
    category: GarmentCategoryId,
    templateLength: number,
  ): PlacementTarget | null {
    const left = landmarks[11];
    const right = landmarks[12];
    if (visibility(left) < VISIBILITY_MIN || visibility(right) < VISIBILITY_MIN) return null;
    const pl = toPx(left);
    const pr = toPx(right);
    const dx = pr.x - pl.x;
    const dy = pr.y - pl.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 10) return null;

    const chestSpan = category === "jaket" ? JACKET_CHEST_SPAN : TOP_CHEST_SPAN;
    let scale = (distance * 1.18) / chestSpan;
    // Jika pinggul terlihat, pastikan hem baju mencapai pinggul (torso panjang
    // tidak membuat baju menggantung terlalu pendek). Dibatasi agar tidak melar.
    const hipLeft = landmarks[23];
    const hipRight = landmarks[24];
    if (
      templateLength > 0.05 &&
      visibility(hipLeft) >= VISIBILITY_MIN &&
      visibility(hipRight) >= VISIBILITY_MIN
    ) {
      const hl = toPx(hipLeft);
      const hr = toPx(hipRight);
      const midX = (pl.x + pr.x) / 2;
      const midY = (pl.y + pr.y) / 2;
      const torso = Math.hypot((hl.x + hr.x) / 2 - midX, (hl.y + hr.y) / 2 - midY);
      const heightScale = (torso * 1.12) / templateLength;
      scale = Math.max(scale, Math.min(heightScale, scale * 1.45));
    }
    const rz = Math.atan2(dy, dx);
    const dNorm = Math.hypot(right.x - left.x, right.y - left.y);
    const ry = clamp(
      -Math.atan2((right.z ?? 0) - (left.z ?? 0), Math.max(dNorm, 0.05)),
      -0.65,
      0.65,
    );
    const anchor = -TOP_SHOULDER_Y * scale;
    return {
      x: (pl.x + pr.x) / 2 - Math.sin(rz) * anchor,
      y: (pl.y + pr.y) / 2 + Math.cos(rz) * anchor,
      scale,
      rz,
      ry,
    };
  }

  private bottomTarget(
    landmarks: NormalizedLandmark[],
    toPx: (landmark: NormalizedLandmark) => Point2,
    category: GarmentCategoryId,
    templateLength: number,
  ): PlacementTarget | null {
    const left = landmarks[23];
    const right = landmarks[24];
    if (visibility(left) < VISIBILITY_MIN || visibility(right) < VISIBILITY_MIN) return null;
    const pl = toPx(left);
    const pr = toPx(right);
    const dx = pr.x - pl.x;
    const dy = pr.y - pl.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 8) return null;

    let scale = (distance * 1.22) / BOTTOM_HIP_SPAN;
    // Panjang bawahan mengikuti lutut (pendek) atau mata kaki (panjang),
    // sehingga celana/rok tidak berhenti di tengah betis untuk kaki panjang.
    const isLong = category === "celana_panjang" || category === "rok_panjang";
    const endLeft = landmarks[isLong ? 27 : 25];
    const endRight = landmarks[isLong ? 28 : 26];
    if (
      templateLength > 0.05 &&
      visibility(endLeft) >= VISIBILITY_MIN &&
      visibility(endRight) >= VISIBILITY_MIN
    ) {
      const el = toPx(endLeft);
      const er = toPx(endRight);
      const midX = (pl.x + pr.x) / 2;
      const midY = (pl.y + pr.y) / 2;
      const length = Math.hypot((el.x + er.x) / 2 - midX, (el.y + er.y) / 2 - midY);
      const heightScale = (length * 1.05) / templateLength;
      scale = Math.max(scale, Math.min(heightScale, scale * 1.5));
    }
    const rz = Math.atan2(dy, dx);
    const dNorm = Math.hypot(right.x - left.x, right.y - left.y);
    const ry = clamp(
      -Math.atan2((right.z ?? 0) - (left.z ?? 0), Math.max(dNorm, 0.05)),
      -0.6,
      0.6,
    );
    const anchor = -BOTTOM_ANCHOR_Y * scale;
    return {
      x: (pl.x + pr.x) / 2 - Math.sin(rz) * anchor,
      y: (pl.y + pr.y) / 2 + Math.cos(rz) * anchor,
      scale,
      rz,
      ry,
    };
  }

  private shoeTarget(
    landmarks: NormalizedLandmark[],
    toPx: (landmark: NormalizedLandmark) => Point2,
    ankleIndex: number,
    heelIndex: number,
    toeIndex: number,
  ): PlacementTarget | null {
    const ankle = landmarks[ankleIndex];
    const heel = landmarks[heelIndex];
    const toe = landmarks[toeIndex];
    if (visibility(ankle) < VISIBILITY_MIN) return null;
    const heelVisible = visibility(heel) >= VISIBILITY_MIN;
    const toeVisible = visibility(toe) >= VISIBILITY_MIN;
    if (!heelVisible && !toeVisible) return null;

    const pa = toPx(ankle);
    const ph = heelVisible ? toPx(heel) : pa;
    const pt = toeVisible ? toPx(toe) : pa;
    const footLen = Math.hypot(pt.x - ph.x, pt.y - ph.y);
    const ankleToe = Math.hypot(pt.x - pa.x, pt.y - pa.y);
    const basis = Math.max(footLen, ankleToe * 0.85, 12);
    const scale = (basis * 1.25) / SHOE_LENGTH;
    const ry =
      footLen > 4
        ? clamp(Math.asin(clamp((pt.x - ph.x) / footLen, -1, 1)), -1.1, 1.1)
        : 0;
    return {
      x: (ph.x + pt.x) / 2,
      y: Math.min(ph.y, pt.y, pa.y),
      scale,
      rz: 0,
      ry,
    };
  }

  private applyTarget(
    part: GarmentPart,
    target: PlacementTarget | null,
    t: number,
    depth: number,
  ): void {
    if (!target) {
      part.object.visible = false;
      resetTransformFilters(part.filters);
      return;
    }
    const f = part.filters;
    const x = f.x.filter(target.x, t);
    const y = f.y.filter(target.y, t);
    const scale = Math.max(1, f.scale.filter(target.scale, t));
    const rz = f.rz.filter(target.rz, t);
    const ry = f.ry.filter(target.ry, t);
    part.object.visible = true;
    part.object.position.set(x, y, depth);
    part.object.rotation.set(0, ry, rz);
    part.object.scale.setScalar(scale);
  }

  /**
   * Potong tepi pakaian dengan siluet tubuh dari segmentation mask MediaPipe:
   * bagian baju di luar badan menjadi transparan dengan tepi lembut, sehingga
   * pakaian terlihat menempel di badan, bukan stiker melayang di atas video.
   */
  private applyBodyMask(material: THREE.Material): void {
    material.transparent = true;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uBodyMask = this.maskUniform;
      shader.uniforms.uMaskUv = this.maskUvUniform;
      shader.uniforms.uResolution = this.maskResolutionUniform;
      shader.uniforms.uMaskEnabled = this.maskEnabledUniform;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform sampler2D uBodyMask;
uniform vec4 uMaskUv;
uniform vec2 uResolution;
uniform float uMaskEnabled;`,
        )
        .replace(
          "#include <dithering_fragment>",
          `
if (uMaskEnabled > 0.5) {
  vec2 screenUv = gl_FragCoord.xy / uResolution;
  vec2 muv = screenUv * uMaskUv.xy + uMaskUv.zw;
  vec2 tap = vec2(2.0) / vec2(textureSize(uBodyMask, 0));
  float body = texture2D(uBodyMask, muv).r * 0.4
    + texture2D(uBodyMask, muv + vec2(tap.x, 0.0)).r * 0.15
    + texture2D(uBodyMask, muv - vec2(tap.x, 0.0)).r * 0.15
    + texture2D(uBodyMask, muv + vec2(0.0, tap.y)).r * 0.15
    + texture2D(uBodyMask, muv - vec2(0.0, tap.y)).r * 0.15;
  gl_FragColor.a *= smoothstep(0.18, 0.55, body);
}
#include <dithering_fragment>`,
        );
    };
    material.customProgramCacheKey = () => "virtualy-body-mask";
    material.needsUpdate = true;
  }

  private updateBodyMask(mask: MPMask | null): void {
    if (!mask) {
      this.maskEnabledUniform.value = 0;
      return;
    }
    const data = mask.getAsUint8Array();
    const width = mask.width;
    const height = mask.height;
    if (
      !this.maskTexture ||
      this.maskTexture.image.width !== width ||
      this.maskTexture.image.height !== height
    ) {
      this.maskTexture?.dispose();
      this.maskTexture = new THREE.DataTexture(
        data,
        width,
        height,
        THREE.RedFormat,
        THREE.UnsignedByteType,
      );
      this.maskTexture.magFilter = THREE.LinearFilter;
      this.maskTexture.minFilter = THREE.LinearFilter;
      this.maskTexture.generateMipmaps = false;
      this.maskTexture.unpackAlignment = 1;
      this.maskUniform.value = this.maskTexture;
    } else {
      (this.maskTexture.image.data as Uint8Array).set(data);
    }
    this.maskTexture.needsUpdate = true;
    this.maskEnabledUniform.value = 1;
    mask.close();
  }

  private updateLighting(now: number): void {
    if (this.lumaContext && this.video.readyState >= 2 && now - this.lastLumaAt >= 500) {
      this.lastLumaAt = now;
      this.lumaContext.drawImage(this.video, 0, 0, 32, 18);
      const data = this.lumaContext.getImageData(0, 0, 32, 18).data;
      let sum = 0;
      for (let index = 0; index < data.length; index += 4) {
        sum += 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
      }
      const luminance = sum / (32 * 18 * 255);
      this.targetHemi = 0.55 + luminance * 1.25;
      this.targetKey = 0.7 + luminance * 1.8;
    }
    this.hemisphere.intensity += (this.targetHemi - this.hemisphere.intensity) * 0.06;
    this.keyLight.intensity += (this.targetKey - this.keyLight.intensity) * 0.06;
  }

  private emitHint(hint: string | null): void {
    if (hint === this.lastHint) return;
    this.lastHint = hint;
    this.callbacks.onHint(hint);
  }
}