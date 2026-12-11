import * as THREE from "three";
import { disposeObject } from "./dispose";
import { readableTextColor } from "./store-theme";

const CANVAS_WIDTH = 1024;
const CANVAS_HEIGHT = 320;
const BANNER_WIDTH = 3.2;
const BANNER_HEIGHT = BANNER_WIDTH * (CANVAS_HEIGHT / CANVAS_WIDTH);
/** Tergantung dari rel lampu tengah; bagian bawah ±2,85 m, jauh di atas kepala pembeli. */
const BANNER_POSITION = new THREE.Vector3(0, 3.35, 1.2);

export interface BrandBannerContent {
  storeName: string;
  tagline: string;
  accentColor: string;
  logoUrl: string | null;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "V").slice(0, 2)).toUpperCase();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Logo dari domain lain tanpa CORS gagal dimuat, lalu banner memakai inisial.
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Logo toko gagal dimuat."));
    image.src = src;
  });
}

/**
 * Papan nama toko yang menggantung di tengah ruangan: warna aksen, logo, nama,
 * dan tagline milik masing-masing lapak. Tidak ikut tabrakan karena di atas kepala.
 */
export class StoreBrandBanner {
  readonly group = new THREE.Group();

  private readonly canvas = document.createElement("canvas");
  private readonly context: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly cordMaterial = new THREE.MeshStandardMaterial({ color: "#242827", metalness: 0.7, roughness: 0.4 });
  private renderToken = 0;

  constructor(scene: THREE.Scene) {
    this.group.name = "store-brand-banner";
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    const context = this.canvas.getContext("2d");
    if (!context) throw new Error("Canvas 2D tidak tersedia untuk papan nama toko.");
    this.context = context;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const material = new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false });
    const geometry = new THREE.PlaneGeometry(BANNER_WIDTH, BANNER_HEIGHT);
    const front = new THREE.Mesh(geometry, material);
    const back = new THREE.Mesh(geometry, material);
    back.rotation.y = Math.PI;
    back.position.z = -0.012;
    this.group.add(front, back);

    const cordLength = 4.08 - (BANNER_POSITION.y + BANNER_HEIGHT / 2);
    const cordGeometry = new THREE.CylinderGeometry(0.008, 0.008, cordLength, 6);
    for (const side of [-1, 1]) {
      const cord = new THREE.Mesh(cordGeometry, this.cordMaterial);
      cord.position.set(side * (BANNER_WIDTH / 2 - 0.15), BANNER_HEIGHT / 2 + cordLength / 2, -0.006);
      this.group.add(cord);
    }

    this.group.position.copy(BANNER_POSITION);
    scene.add(this.group);
  }

  /** Gambar ulang papan nama. Logo dimuat async; pemanggilan baru membatalkan yang lama. */
  async setContent(content: BrandBannerContent): Promise<void> {
    const token = ++this.renderToken;
    this.draw(content, null);
    if (!content.logoUrl) return;
    try {
      const logo = await loadImage(content.logoUrl);
      if (token === this.renderToken) this.draw(content, logo);
    } catch {
      // Inisial tetap tampil bila logo tidak bisa dimuat.
    }
  }

  private draw(content: BrandBannerContent, logo: HTMLImageElement | null): void {
    const context = this.context;
    const ink = readableTextColor(content.accentColor);
    context.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.fillStyle = content.accentColor;
    context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.strokeStyle = ink === "#FFFFFF" ? "rgba(255,255,255,.35)" : "rgba(29,43,83,.25)";
    context.lineWidth = 6;
    context.strokeRect(18, 18, CANVAS_WIDTH - 36, CANVAS_HEIGHT - 36);

    // Kotak logo putih agar logo berwarna apa pun tetap terbaca.
    const box = 220;
    const boxX = 56;
    const boxY = (CANVAS_HEIGHT - box) / 2;
    context.fillStyle = "#FFFFFF";
    context.beginPath();
    context.roundRect(boxX, boxY, box, box, 28);
    context.fill();
    if (logo) {
      const scale = Math.min((box - 32) / logo.naturalWidth, (box - 32) / logo.naturalHeight);
      const width = logo.naturalWidth * scale;
      const height = logo.naturalHeight * scale;
      context.drawImage(logo, boxX + (box - width) / 2, boxY + (box - height) / 2, width, height);
    } else {
      context.fillStyle = content.accentColor;
      context.font = "700 104px Bitter, Georgia, serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(initials(content.storeName), boxX + box / 2, boxY + box / 2 + 6, box - 30);
    }

    const textX = boxX + box + 48;
    const textWidth = CANVAS_WIDTH - textX - 56;
    context.textAlign = "left";
    context.fillStyle = ink;
    context.textBaseline = content.tagline ? "alphabetic" : "middle";
    context.font = "700 84px Bitter, Georgia, serif";
    context.fillText(content.storeName, textX, content.tagline ? 160 : CANVAS_HEIGHT / 2, textWidth);
    if (content.tagline) {
      context.globalAlpha = 0.85;
      context.font = "500 40px 'Plus Jakarta Sans', Poppins, sans-serif";
      context.fillText(content.tagline, textX, 226, textWidth);
      context.globalAlpha = 1;
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.renderToken += 1;
    disposeObject(this.group);
    this.group.removeFromParent();
  }
}
