import * as THREE from "three";
import {
  CATEGORY_BY_ID,
  GARMENT_CATEGORIES,
  type GarmentCategoryId,
} from "./catalog";
import { disposeObject } from "./dispose";

export const SLOTS_PER_RAIL = 10;
export const MAX_PRODUCTS_PER_CATEGORY = SLOTS_PER_RAIL * 2;

type RackTier = "upper" | "lower";

interface RackSlot {
  readonly id: string;
  readonly category: GarmentCategoryId;
  readonly tier: RackTier;
  readonly anchor: THREE.Group;
  productId: string | null;
}

interface RackUnit {
  readonly category: GarmentCategoryId;
  readonly group: THREE.Group;
}

interface RackMaterials {
  readonly frameBlack: THREE.MeshStandardMaterial;
  readonly rubberPad: THREE.MeshStandardMaterial;
  readonly steelBolt: THREE.MeshStandardMaterial;
}

const RACK_WIDTH = 1.82;
const RACK_DEPTH = 0.62;
/** Jarak berdiri dari sisi depan rak saat berjalan ke sana: seluruh rak terlihat, produk tetap dalam radius interaksi 2 m. */
const STANDING_CLEARANCE = 1.6;
const SHOE_RACK_WIDTH = 3.65;
const SHOE_RACK_DEPTH = 1.14;
const UPPER_RAIL_Y = 2.42;
const LOWER_RAIL_Y = 1.22;
const HANGER_ANGLE = Math.PI / 2 - 0.12;
const RAIL_HEIGHTS: Record<RackTier, number> = {
  upper: UPPER_RAIL_Y,
  lower: LOWER_RAIL_Y,
};

const RACK_LAYOUT: Record<
  GarmentCategoryId,
  { readonly position: readonly [number, number, number]; readonly rotationY: number }
> = {
  kaos_pendek: { position: [-8.1, 0, 4.5], rotationY: Math.PI / 2 },
  kaos_panjang: { position: [-8.1, 0, 1.5], rotationY: Math.PI / 2 },
  kemeja_pendek: { position: [-8.1, 0, -1.5], rotationY: Math.PI / 2 },
  kemeja_panjang: { position: [-8.1, 0, -4.5], rotationY: Math.PI / 2 },
  jaket: { position: [8.1, 0, -4.5], rotationY: -Math.PI / 2 },
  celana_panjang: { position: [8.1, 0, -1.5], rotationY: -Math.PI / 2 },
  rok_panjang: { position: [8.1, 0, 1.5], rotationY: -Math.PI / 2 },
  rok_pendek: { position: [8.1, 0, 4.5], rotationY: -Math.PI / 2 },
  celana_pendek: { position: [-1.8, 0, -0.8], rotationY: 0 },
  sepatu: { position: [1.8, 0, -0.8], rotationY: 0 },
};

function hangingSlotX(column: number, rackWidth: number): number {
  const halfSpan = (rackWidth - 0.16) * 0.5;
  return -halfSpan + (column * halfSpan * 2) / (SLOTS_PER_RAIL - 1);
}

function createCategoryLabel(category: GarmentCategoryId, poleTopY: number): THREE.Mesh {
  const definition = CATEGORY_BY_ID[category];
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D tidak tersedia untuk label rak.");
  context.fillStyle = "#F6F3EC";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#232629";
  context.font = "600 38px Poppins, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(`${definition.unit}. ${definition.shortLabel}`, 256, 64, 470);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 0.3), material);
  label.position.set(0, poleTopY + 0.19, 0.015);
  return label;
}

export class DisplayRacks {
  readonly group = new THREE.Group();

  private readonly slots: RackSlot[] = [];
  private readonly units = new Map<GarmentCategoryId, RackUnit>();
  private readonly productSlots = new Map<string, RackSlot>();
  private frameMaterial: THREE.MeshStandardMaterial | null = null;

  constructor(scene: THREE.Scene) {
    this.group.name = "ten-category-double-tier-racks";
    scene.add(this.group);

    const materials: RackMaterials = {
      frameBlack: new THREE.MeshStandardMaterial({
        color: "#232629",
        roughness: 0.38,
        metalness: 0.78,
      }),
      rubberPad: new THREE.MeshStandardMaterial({
        color: "#141618",
        roughness: 0.88,
        metalness: 0.08,
      }),
      steelBolt: new THREE.MeshStandardMaterial({
        color: "#9BA3AD",
        roughness: 0.28,
        metalness: 0.88,
      }),
    };
    this.frameMaterial = materials.frameBlack;

    for (const category of GARMENT_CATEGORIES) {
      this.buildDoubleTierRack(category.id, materials);
    }
  }

  private buildDoubleTierRack(category: GarmentCategoryId, materials: RackMaterials): void {
    const layout = RACK_LAYOUT[category];
    const rackWidth = category === "sepatu" ? SHOE_RACK_WIDTH : RACK_WIDTH;
    const rackDepth = category === "sepatu" ? SHOE_RACK_DEPTH : RACK_DEPTH;
    const unit = new THREE.Group();
    unit.name = `rack-${CATEGORY_BY_ID[category].unit}-${category}`;
    unit.position.fromArray(layout.position);
    unit.rotation.y = layout.rotationY;
    this.group.add(unit);
    this.units.set(category, { category, group: unit });

    const footBarY = 0.035;
    const poleTopY = UPPER_RAIL_Y + 0.09;
    const poleHeight = poleTopY - footBarY;
    const footBarGeometry = new THREE.BoxGeometry(0.055, 0.05, rackDepth);
    const poleGeometry = new THREE.BoxGeometry(0.045, poleHeight, 0.045);
    const capGeometry = new THREE.BoxGeometry(0.052, 0.025, 0.052);
    const padGeometry = new THREE.CylinderGeometry(0.026, 0.03, 0.014, 12);
    const collarGeometry = new THREE.BoxGeometry(0.068, 0.075, 0.068);
    const boltGeometry = new THREE.CylinderGeometry(0.005, 0.005, 0.074, 8);

    for (const side of [-1, 1]) {
      const poleX = side * (rackWidth * 0.5);

      const footBar = new THREE.Mesh(footBarGeometry, materials.frameBlack);
      footBar.position.set(poleX, footBarY, 0);
      footBar.castShadow = footBar.receiveShadow = true;
      unit.add(footBar);

      for (const padZ of [-(rackDepth * 0.5 - 0.055), rackDepth * 0.5 - 0.055]) {
        const pad = new THREE.Mesh(padGeometry, materials.rubberPad);
        pad.position.set(poleX, 0.007, padZ);
        pad.receiveShadow = true;
        unit.add(pad);
      }

      const pole = new THREE.Mesh(poleGeometry, materials.frameBlack);
      pole.position.set(poleX, footBarY + poleHeight * 0.5, 0);
      pole.castShadow = pole.receiveShadow = true;
      unit.add(pole);

      const cap = new THREE.Mesh(capGeometry, materials.frameBlack);
      cap.position.set(poleX, poleTopY + 0.008, 0);
      unit.add(cap);

      for (const tier of ["upper", "lower"] as const) {
        const railY = RAIL_HEIGHTS[tier];
        const collar = new THREE.Mesh(collarGeometry, materials.frameBlack);
        collar.position.set(poleX, railY, 0);
        collar.castShadow = true;
        unit.add(collar);

        const bolt = new THREE.Mesh(boltGeometry, materials.steelBolt);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(poleX, railY, 0);
        unit.add(bolt);
      }
    }

    const baseBarGeometry = new THREE.BoxGeometry(rackWidth, 0.035, 0.035);
    for (const z of [-rackDepth * 0.35, rackDepth * 0.35]) {
      const baseBar = new THREE.Mesh(baseBarGeometry, materials.frameBlack);
      baseBar.position.set(0, 0.065, z);
      baseBar.castShadow = baseBar.receiveShadow = true;
      unit.add(baseBar);
    }

    const railGeometry = new THREE.BoxGeometry(rackWidth, 0.04, 0.04);
    const shelfGeometry = new THREE.BoxGeometry(rackWidth, 0.04, rackDepth * 0.84);
    for (const tier of ["upper", "lower"] as const) {
      const railY = RAIL_HEIGHTS[tier];
      const rail = new THREE.Mesh(
        category === "sepatu" ? shelfGeometry : railGeometry,
        materials.frameBlack,
      );
      rail.position.set(0, railY, 0);
      rail.castShadow = rail.receiveShadow = true;
      unit.add(rail);

      for (let column = 0; column < SLOTS_PER_RAIL; column += 1) {
        const anchor = new THREE.Group();
        anchor.name = `slot-${category}-${tier}-${column + 1}`;
        anchor.position.set(hangingSlotX(column, rackWidth), railY + 0.022, 0);
        anchor.rotation.y = category === "sepatu" ? 0 : HANGER_ANGLE;
        unit.add(anchor);
        this.slots.push({
          id: `${category}:${tier}:${column + 1}`,
          category,
          tier,
          anchor,
          productId: null,
        });
      }
    }

    const labelBacking = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.34, 0.025),
      materials.frameBlack,
    );
    labelBacking.position.set(0, poleTopY + 0.19, 0);
    unit.add(labelBacking, createCategoryLabel(category, poleTopY));
  }

  private compactCategory(category: GarmentCategoryId): void {
    const categorySlots = this.slots.filter((slot) => slot.category === category);
    const remaining = categorySlots.flatMap((slot) => {
      const object = slot.anchor.children[0];
      if (!slot.productId || !object) return [];
      return [{ productId: slot.productId, object }];
    });

    for (const slot of categorySlots) {
      slot.anchor.clear();
      slot.productId = null;
    }

    remaining.forEach(({ productId, object }, index) => {
      const slot = categorySlots[index];
      if (!slot) return;
      slot.productId = productId;
      slot.anchor.add(object);
      this.productSlots.set(productId, slot);
    });
  }

  addProduct(category: GarmentCategoryId, productId: string, object: THREE.Object3D): RackSlot {
    const slot =
      this.slots.find(
        (candidate) =>
          candidate.category === category && candidate.tier === "upper" && candidate.productId === null,
      ) ??
      this.slots.find(
        (candidate) =>
          candidate.category === category && candidate.tier === "lower" && candidate.productId === null,
      );
    if (!slot) {
      throw new Error(
        `Rak ${CATEGORY_BY_ID[category].label} sudah penuh. Maksimal ${MAX_PRODUCTS_PER_CATEGORY} produk per kategori (${SLOTS_PER_RAIL} di atas dan ${SLOTS_PER_RAIL} di bawah).`,
      );
    }

    slot.productId = productId;
    slot.anchor.add(object);
    this.productSlots.set(productId, slot);
    return slot;
  }

  removeProduct(productId: string): THREE.Object3D | null {
    const slot = this.productSlots.get(productId);
    if (!slot) return null;
    const object = slot.anchor.children[0] ?? null;
    object?.removeFromParent();
    slot.productId = null;
    this.productSlots.delete(productId);
    this.compactCategory(slot.category);
    return object;
  }

  clear(): void {
    for (const slot of this.slots) {
      slot.anchor.clear();
      slot.productId = null;
    }
    this.productSlots.clear();
  }

  getProductRoot(productId: string): THREE.Object3D | null {
    const slot = this.productSlots.get(productId);
    return slot?.anchor.children[0] ?? null;
  }

  getCategoryCount(category: GarmentCategoryId): number {
    return this.slots.filter((slot) => slot.category === category && slot.productId !== null).length;
  }

  getCollisionBoxes(): THREE.Box3[] {
    this.group.updateMatrixWorld(true);
    return [...this.units.values()].map((unit) => new THREE.Box3().setFromObject(unit.group));
  }

  /** Titik berdiri & arah pandang saat berjalan ke rak kategori ini. */
  getStandingView(category: GarmentCategoryId): { position: THREE.Vector3; target: THREE.Vector3 } {
    const unit = this.units.get(category);
    if (!unit) throw new Error(`Rak untuk kategori ${category} tidak ditemukan.`);
    const target = unit.group.getWorldPosition(new THREE.Vector3());
    target.y = 1.35;
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
      unit.group.getWorldQuaternion(new THREE.Quaternion()),
    );
    const rackDepth = category === "sepatu" ? SHOE_RACK_DEPTH : RACK_DEPTH;
    const position = target.clone().addScaledVector(forward, rackDepth * 0.5 + STANDING_CLEARANCE);
    position.y = 1.65;
    return { position, target };
  }

  /** Titik berdiri & arah pandang tepat di depan satu produk tertentu pada raknya. */
  getProductStandingView(productId: string): { position: THREE.Vector3; target: THREE.Vector3 } | null {
    const slot = this.productSlots.get(productId);
    if (!slot) return null;
    const unit = this.units.get(slot.category);
    if (!unit) return null;
    this.group.updateMatrixWorld(true);
    const object = slot.anchor.children[0];
    const target = object
      ? new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())
      : slot.anchor.getWorldPosition(new THREE.Vector3());
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
      unit.group.getWorldQuaternion(new THREE.Quaternion()),
    );
    const rackDepth = slot.category === "sepatu" ? SHOE_RACK_DEPTH : RACK_DEPTH;
    const unitPos = unit.group.getWorldPosition(new THREE.Vector3());
    // Sejajarkan posisi berdiri sedikit mengikuti posisi horizontal produk, tetap di sisi depan rak.
    const lateral = target.clone().sub(unitPos);
    lateral.y = 0;
    const forwardOffset = lateral.dot(forward);
    lateral.addScaledVector(forward, -forwardOffset);
    const position = unitPos
      .clone()
      .add(lateral)
      .addScaledVector(forward, rackDepth * 0.5 + STANDING_CLEARANCE);
    position.y = 1.65;
    return { position, target };
  }

  /** Warna rangka rak mengikuti tema toko. */
  setFrameColor(color: string): void {
    this.frameMaterial?.color.set(color);
  }

  dispose(): void {
    this.clear();
    disposeObject(this.group);
    this.units.clear();
    this.productSlots.clear();
  }
}
