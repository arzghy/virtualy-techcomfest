import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BoutiqueProduct } from "./catalog";
import { disposeObject } from "./dispose";
import { PlayerHand } from "./PlayerHand";

interface TakeAnimation {
  readonly object: THREE.Object3D;
  readonly product: BoutiqueProduct;
  readonly slotIndex: number;
  startedAt: number;
  readonly startPosition: THREE.Vector3;
  readonly controlPosition: THREE.Vector3;
  readonly startQuaternion: THREE.Quaternion;
  readonly startScale: THREE.Vector3;
  readonly targetScale: THREE.Vector3;
  readonly onComplete?: () => void;
}

const TAKE_DURATION = 1350;
const REACH_END = 0.28;
const LIFT_END = 0.42;
const HAND_RETURN_START = 0.84;
const FLAT_ROTATION = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

export const BASKET_COLLISION = {
  offsetX: -0.38,
  offsetY: -0.4,
  offsetZ: -0.8,
  radius: 0.34,
  minLocalY: -0.03,
  maxLocalY: 0.49,
} as const;

function ease(progress: number): number {
  const value = THREE.MathUtils.clamp(progress, 0, 1);
  return value * value * (3 - 2 * value);
}

function roundedBox(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material,
  radius = 0.01,
): THREE.Mesh {
  return new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 3, radius), material);
}

function makePlasticBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D tidak tersedia untuk material keranjang.");
  for (let y = 0; y < 64; y += 1) {
    for (let x = 0; x < 64; x += 1) {
      const noise = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const value = 126 + Math.round((noise - Math.floor(noise)) * 10);
      context.fillStyle = `rgb(${value},${value},${value})`;
      context.fillRect(x, y, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(4, 4);
  return texture;
}

function createFoldedGarment(product: BoutiqueProduct): THREE.Group {
  const folded = new THREE.Group();
  folded.name = `folded-${product.id}`;
  const primary = new THREE.MeshStandardMaterial({
    color: product.appearance.primaryColor,
    roughness: 0.92,
  });
  const secondary = new THREE.MeshStandardMaterial({
    color: product.appearance.secondaryColor,
    roughness: 0.9,
  });
  const isLowerGarment = product.category.startsWith("celana") || product.category.startsWith("rok");

  const lowerFold = roundedBox(0.165, 0.018, 0.215, secondary, 0.012);
  lowerFold.position.y = -0.01;
  const body = roundedBox(0.17, 0.026, 0.22, primary, 0.014);
  body.position.y = 0.011;
  folded.add(lowerFold, body);

  if (isLowerGarment) {
    const waistband = roundedBox(0.158, 0.012, 0.035, secondary, 0.006);
    waistband.position.set(0, 0.03, -0.086);
    folded.add(waistband);
    for (const side of [-1, 1]) {
      const legFold = roundedBox(0.068, 0.012, 0.145, primary, 0.008);
      legFold.position.set(side * 0.037, 0.03, 0.025);
      folded.add(legFold);
    }
    const centerSeam = roundedBox(0.004, 0.004, 0.12, secondary, 0.002);
    centerSeam.position.set(0, 0.038, 0.025);
    folded.add(centerSeam);
  } else {
    for (const side of [-1, 1]) {
      const sleeve = roundedBox(0.035, 0.013, 0.135, primary, 0.008);
      sleeve.position.set(side * 0.05, 0.031, 0.014);
      sleeve.rotation.y = side * 0.1;
      folded.add(sleeve);
    }
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.005, 8, 24, Math.PI), secondary);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.04, -0.072);
    folded.add(collar);
    const foldedEdge = roundedBox(0.12, 0.004, 0.008, secondary, 0.002);
    foldedEdge.position.set(0, 0.03, 0.092);
    folded.add(foldedEdge);
  }
  return folded;
}

function createShoePair(product: BoutiqueProduct): THREE.Group {
  const pair = new THREE.Group();
  pair.name = `pair-${product.id}`;
  const upper = new THREE.MeshStandardMaterial({
    color: product.appearance.primaryColor,
    roughness: 0.8,
  });
  const sole = new THREE.MeshStandardMaterial({
    color: product.appearance.secondaryColor,
    roughness: 0.92,
  });

  for (const side of [-1, 1]) {
    const shoe = new THREE.Group();
    shoe.position.x = side * 0.044;
    const outsole = roundedBox(0.064, 0.014, 0.19, sole, 0.018);
    outsole.position.y = -0.018;
    const upperMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), upper);
    upperMesh.scale.set(0.029, 0.028, 0.075);
    upperMesh.position.set(0, 0.012, 0.012);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), upper);
    toe.scale.set(0.03, 0.018, 0.043);
    toe.position.set(0, 0.002, 0.061);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.005, 8, 20), sole);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.037, -0.052);
    shoe.add(outsole, upperMesh, toe, collar);
    for (const z of [-0.015, 0.005, 0.025]) {
      const lace = roundedBox(0.041, 0.003, 0.005, sole, 0.001);
      lace.position.set(0, 0.039, z);
      shoe.add(lace);
    }
    pair.add(shoe);
  }
  return pair;
}

export class ShoppingBasket {
  readonly group = new THREE.Group();

  private readonly camera: THREE.PerspectiveCamera;
  private readonly scene: THREE.Scene;
  private readonly leftHand: PlayerHand;
  private readonly rightHand: PlayerHand;
  private readonly contents = new THREE.Group();
  private readonly pendingAnimations: TakeAnimation[] = [];
  private activeAnimation: TakeAnimation | null = null;
  private itemCount = 0;
  private docking: {
    startedAt: number;
    fromPosition: THREE.Vector3;
    fromQuaternion: THREE.Quaternion;
    toPosition: THREE.Vector3;
    toQuaternion: THREE.Quaternion;
  } | null = null;

  constructor(camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.camera = camera;
    this.scene = scene;
    this.leftHand = new PlayerHand(scene, "left");
    this.rightHand = new PlayerHand(scene, "right");
    this.group.name = "player-shopping-basket";
    this.group.position.set(
      BASKET_COLLISION.offsetX,
      BASKET_COLLISION.offsetY,
      BASKET_COLLISION.offsetZ,
    );
    this.group.rotation.set(-0.08, 0.12, 0);
    camera.add(this.group);
    this.group.add(this.contents);
    this.buildBasket();
  }

  private buildBasket(): void {
    const plasticTexture = makePlasticBumpTexture();
    const plastic = new THREE.MeshPhysicalMaterial({
      color: "#24567A",
      roughness: 0.4,
      metalness: 0,
      clearcoat: 0.26,
      clearcoatRoughness: 0.52,
      bumpMap: plasticTexture,
      bumpScale: 0.004,
    });
    const grip = new THREE.MeshPhysicalMaterial({
      color: "#173A55",
      roughness: 0.58,
      clearcoat: 0.14,
      bumpMap: plasticTexture,
      bumpScale: 0.006,
    });
    const beamGeometry = new RoundedBoxGeometry(1, 1, 1, 2, 0.16);
    const addBeam = (
      start: THREE.Vector3,
      end: THREE.Vector3,
      thickness: number,
      material: THREE.Material = plastic,
    ): void => {
      const direction = end.clone().sub(start);
      const beam = new THREE.Mesh(beamGeometry, material);
      beam.position.copy(start).add(end).multiplyScalar(0.5);
      beam.scale.set(thickness, direction.length(), thickness);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      this.group.add(beam);
    };

    const base = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.028, 0.28, 4, 0.025), plastic);
    base.position.y = -0.014;
    this.group.add(base);

    const levels = [
      { y: 0.025, width: 0.43, depth: 0.29, thickness: 0.014 },
      { y: 0.105, width: 0.455, depth: 0.31, thickness: 0.009 },
      { y: 0.18, width: 0.485, depth: 0.335, thickness: 0.009 },
      { y: 0.25, width: 0.51, depth: 0.36, thickness: 0.018 },
    ];
    for (const level of levels) {
      for (const side of [-1, 1]) {
        addBeam(
          new THREE.Vector3(-level.width / 2, level.y, side * level.depth / 2),
          new THREE.Vector3(level.width / 2, level.y, side * level.depth / 2),
          level.thickness,
        );
        addBeam(
          new THREE.Vector3(side * level.width / 2, level.y, -level.depth / 2),
          new THREE.Vector3(side * level.width / 2, level.y, level.depth / 2),
          level.thickness,
        );
      }
    }

    for (let index = 0; index <= 8; index += 1) {
      const ratio = index / 8 - 0.5;
      for (const side of [-1, 1]) {
        addBeam(
          new THREE.Vector3(ratio * 0.38, 0.025, side * 0.145),
          new THREE.Vector3(ratio * 0.46, 0.25, side * 0.18),
          0.009,
        );
      }
    }
    for (let index = 0; index <= 4; index += 1) {
      const ratio = index / 4 - 0.5;
      for (const side of [-1, 1]) {
        addBeam(
          new THREE.Vector3(side * 0.215, 0.025, ratio * 0.25),
          new THREE.Vector3(side * 0.255, 0.25, ratio * 0.32),
          0.009,
        );
      }
    }

    for (const z of [-0.055, 0.055]) {
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.245, 0.235, z),
        new THREE.Vector3(-0.17, 0.395, z),
        new THREE.Vector3(0, 0.46, z),
        new THREE.Vector3(0.17, 0.395, z),
        new THREE.Vector3(0.245, 0.235, z),
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 36, 0.014, 10, false), plastic);
      const handleGrip = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.12, 6, 16), grip);
      handleGrip.rotation.z = Math.PI / 2;
      handleGrip.position.set(0, 0.46, z);
      this.group.add(handle, handleGrip);
      for (const side of [-1, 1]) {
        const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 20), grip);
        pivot.rotation.z = Math.PI / 2;
        pivot.position.set(side * 0.258, 0.225, z);
        this.group.add(pivot);
      }
    }

    this.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = false;
        object.receiveShadow = true;
      }
    });
  }

  private updateCarryHand(walkPhase: number, walkMotion: number): void {
    const gripPosition = this.group.localToWorld(new THREE.Vector3(0, 0.47, 0.055));
    const shoulderPosition = this.camera.localToWorld(new THREE.Vector3(-0.25, -0.2, 0.02));
    const armDirection = gripPosition.clone().sub(shoulderPosition).normalize();
    const grip = 0.96 + Math.sin(walkPhase * 2) * 0.035 * walkMotion;
    this.leftHand.setPose(
      gripPosition,
      gripPosition.clone().addScaledVector(armDirection, 0.2),
      grip,
      gripPosition.distanceTo(shoulderPosition) * 0.9,
    );
  }

  private updateRestingRightHand(walkPhase: number, walkMotion: number): void {
    if (walkMotion < 0.025) {
      this.rightHand.hide();
      return;
    }
    const swing = Math.sin(walkPhase) * walkMotion;
    const handPosition = this.camera.localToWorld(
      new THREE.Vector3(
        0.36 + Math.cos(walkPhase) * 0.012 * walkMotion,
        -0.38 + Math.abs(swing) * 0.018,
        -0.52 + swing * 0.12,
      ),
    );
    const shoulderPosition = this.camera.localToWorld(new THREE.Vector3(0.25, -0.2, 0.02));
    const armDirection = handPosition.clone().sub(shoulderPosition).normalize();
    this.rightHand.setPose(
      handPosition,
      handPosition.clone().addScaledVector(armDirection, 0.2),
      0.16,
      handPosition.distanceTo(shoulderPosition) * 0.9,
    );
  }

  private getSlotPosition(slotIndex: number): THREE.Vector3 {
    const column = slotIndex % 2;
    const layer = Math.floor(slotIndex / 2);
    return new THREE.Vector3((column - 0.5) * 0.19, 0.055 + layer * 0.046, 0);
  }

  private placeNeatly(product: BoutiqueProduct, slotIndex: number): void {
    const item = product.category === "sepatu" ? createShoePair(product) : createFoldedGarment(product);
    item.position.copy(this.getSlotPosition(slotIndex));
    this.contents.add(item);
  }

  setContents(products: readonly BoutiqueProduct[]): void {
    this.cancelAnimations();
    for (const child of [...this.contents.children]) {
      this.contents.remove(child);
      disposeObject(child);
    }
    this.itemCount = 0;
    for (const product of products) {
      this.placeNeatly(product, this.itemCount);
      this.itemCount += 1;
    }
    this.rightHand.hide();
  }

  private cancelAnimations(): void {
    const active = this.activeAnimation;
    this.activeAnimation = null;
    const pending = this.pendingAnimations.splice(0);
    active?.object.removeFromParent();
    for (const animation of pending) animation.object.removeFromParent();
  }

  get isTaking(): boolean {
    return this.activeAnimation !== null || this.pendingAnimations.length > 0;
  }

  add(
    product: BoutiqueProduct,
    source: THREE.Object3D,
    reducedMotion: boolean,
    onComplete?: () => void,
  ): void {
    const slotIndex = this.itemCount;
    this.itemCount += 1;
    if (reducedMotion) {
      this.placeNeatly(product, slotIndex);
      onComplete?.();
      return;
    }

    source.updateWorldMatrix(true, false);
    const object = source.clone(true);
    const startPosition = new THREE.Vector3();
    const startQuaternion = new THREE.Quaternion();
    const startScale = new THREE.Vector3();
    source.matrixWorld.decompose(startPosition, startQuaternion, startScale);
    object.position.copy(startPosition);
    object.quaternion.copy(startQuaternion);
    object.scale.copy(startScale);
    object.visible = false;
    this.scene.add(object);

    const bounds = new THREE.Box3().setFromObject(source);
    const size = bounds.getSize(new THREE.Vector3());
    const largestDimension = Math.max(size.x, size.y, size.z, 0.001);
    const travelSize = product.category === "sepatu" ? 0.22 : 0.24;
    const targetScale = startScale.clone().multiplyScalar(travelSize / largestDimension);
    const controlPosition = startPosition.clone().add(new THREE.Vector3(0, 0.65, 0));

    this.pendingAnimations.push({
      object,
      product,
      slotIndex,
      startedAt: 0,
      startPosition,
      controlPosition,
      startQuaternion,
      startScale,
      targetScale,
      onComplete,
    });
  }

  get isDocked(): boolean {
    return this.docking !== null;
  }

  /** Letakkan keranjang di meja kasir (koordinat dunia). */
  dockAt(position: THREE.Vector3, quaternion: THREE.Quaternion): void {
    if (this.docking) return;
    this.finishAnimations();
    this.scene.attach(this.group);
    this.docking = {
      startedAt: -1,
      fromPosition: this.group.position.clone(),
      fromQuaternion: this.group.quaternion.clone(),
      toPosition: position.clone(),
      toQuaternion: quaternion.clone(),
    };
    this.leftHand.hide();
    this.rightHand.hide();
  }

  /** Ambil lagi keranjang dari meja ke tangan kiri. */
  undock(): void {
    if (!this.docking) return;
    this.docking = null;
    this.camera.attach(this.group);
    this.group.rotation.set(-0.08, 0.12, 0);
  }

  private finishAnimations(): void {
    const animations = [this.activeAnimation, ...this.pendingAnimations].filter(
      (animation): animation is TakeAnimation => animation !== null,
    );
    this.activeAnimation = null;
    this.pendingAnimations.length = 0;
    for (const animation of animations) {
      animation.object.removeFromParent();
      this.placeNeatly(animation.product, animation.slotIndex);
      animation.onComplete?.();
    }
  }

  private updateDocking(now: number): void {
    const docking = this.docking;
    if (!docking) return;
    if (docking.startedAt < 0) docking.startedAt = now;
    const progress = ease((now - docking.startedAt) / 650);
    this.group.position.lerpVectors(docking.fromPosition, docking.toPosition, progress);
    this.group.position.y += Math.sin(progress * Math.PI) * 0.12;
    this.group.quaternion.slerpQuaternions(docking.fromQuaternion, docking.toQuaternion, progress);
  }

  update(now: number, walkPhase: number, walkMotion: number): void {
    if (this.docking) {
      this.updateDocking(now);
      return;
    }
    const sway = Math.sin(walkPhase) * walkMotion;
    const step = Math.sin(walkPhase * 2) * walkMotion;
    this.group.position.set(
      BASKET_COLLISION.offsetX + sway * 0.018,
      BASKET_COLLISION.offsetY + step * 0.014,
      BASKET_COLLISION.offsetZ,
    );
    this.group.rotation.set(-0.08 + step * 0.022, 0.12 + sway * 0.016, sway * 0.032);
    // Sinkronkan matrix dunia kamera & keranjang sebelum menaruh kedua tangan agar tidak tertinggal 1 frame.
    this.camera.updateMatrixWorld(true);
    this.updateCarryHand(walkPhase, walkMotion);

    if (!this.activeAnimation) {
      this.activeAnimation = this.pendingAnimations.shift() ?? null;
      if (this.activeAnimation) this.activeAnimation.startedAt = now;
    }
    const animation = this.activeAnimation;
    if (!animation) {
      this.updateRestingRightHand(walkPhase, walkMotion);
      return;
    }

    this.group.updateWorldMatrix(true, false);
    const progress = THREE.MathUtils.clamp((now - animation.startedAt) / TAKE_DURATION, 0, 1);
    const targetPosition = this.group.localToWorld(this.getSlotPosition(animation.slotIndex));
    const restPosition = this.camera.localToWorld(new THREE.Vector3(0.36, -0.34, -0.52));
    const shoulderPosition = this.camera.localToWorld(new THREE.Vector3(0.25, -0.2, 0.02));
    const liftPosition = animation.startPosition.clone().add(new THREE.Vector3(0, 0.18, 0));
    const handPosition = new THREE.Vector3();
    const reachDirection = animation.startPosition.clone().sub(restPosition).normalize();
    let grip = ease((progress - 0.22) / 0.14);

    if (progress < REACH_END) {
      const reachProgress = ease(progress / REACH_END);
      handPosition.lerpVectors(restPosition, animation.startPosition, reachProgress);
      animation.object.visible = false;
    } else {
      animation.object.visible = true;
      if (progress < LIFT_END) {
        const liftProgress = ease((progress - REACH_END) / (LIFT_END - REACH_END));
        animation.object.position.lerpVectors(animation.startPosition, liftPosition, liftProgress);
        handPosition.copy(animation.object.position);
      } else {
        const carryProgress = ease((progress - LIFT_END) / (1 - LIFT_END));
        const inverse = 1 - carryProgress;
        animation.object.position
          .copy(liftPosition)
          .multiplyScalar(inverse * inverse)
          .addScaledVector(animation.controlPosition, 2 * inverse * carryProgress)
          .addScaledVector(targetPosition, carryProgress * carryProgress);
        if (progress < HAND_RETURN_START) {
          handPosition.copy(animation.object.position);
        } else {
          const returnProgress = ease((progress - HAND_RETURN_START) / (1 - HAND_RETURN_START));
          handPosition.lerpVectors(animation.object.position, restPosition, returnProgress);
          grip *= 1 - returnProgress;
        }
      }

      const rotationProgress = ease((progress - REACH_END) / (1 - REACH_END));
      const targetQuaternion = this.group.getWorldQuaternion(new THREE.Quaternion()).multiply(FLAT_ROTATION);
      animation.object.quaternion.slerpQuaternions(
        animation.startQuaternion,
        targetQuaternion,
        rotationProgress,
      );
      const scaleProgress = ease((progress - LIFT_END) / (1 - LIFT_END));
      animation.object.scale.lerpVectors(animation.startScale, animation.targetScale, scaleProgress);
    }

    const handDirection = handPosition.clone().sub(restPosition);
    if (handDirection.lengthSq() < 0.0001) handDirection.copy(reachDirection);
    else handDirection.normalize();
    const handLookAt = handPosition.clone().addScaledVector(handDirection, 0.2);
    this.rightHand.setPose(
      handPosition,
      handLookAt,
      grip,
      handPosition.distanceTo(shoulderPosition) * 0.9,
    );

    if (progress < 1) return;
    animation.object.removeFromParent();
    this.placeNeatly(animation.product, animation.slotIndex);
    this.rightHand.hide();
    this.activeAnimation = null;
    animation.onComplete?.();
  }

  dispose(): void {
    this.activeAnimation?.object.removeFromParent();
    for (const animation of this.pendingAnimations) animation.object.removeFromParent();
    this.pendingAnimations.length = 0;
    this.activeAnimation = null;
    this.leftHand.dispose();
    this.rightHand.dispose();
    disposeObject(this.group);
  }
}
