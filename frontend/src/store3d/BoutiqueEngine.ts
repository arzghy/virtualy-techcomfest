import * as THREE from "three";
import type { ResolvedTheme } from "@/lib/theme";
import { BOUTIQUE_DIMENSIONS, BoutiqueRoom, FITTING_ROOM_INTERACTION } from "./BoutiqueRoom";
import { DisplayRacks, MAX_PRODUCTS_PER_CATEGORY } from "./DisplayRacks";
import { GarmentLoader, type GarmentInstance } from "./GarmentLoader";
import { ScenicWindowView } from "./ScenicWindowView";
import { StoreBrandBanner } from "./StoreBrandBanner";
import type { StoreTheme } from "./store-theme";
import { BASKET_COLLISION, ShoppingBasket } from "./ShoppingBasket";
import { CASHIER_INTERACTION, CASHIER_VIEW } from "./CashierCounter3D";
import {
  CATEGORY_BY_ID,
  GARMENT_CATEGORIES,
  type AssetLoadReport,
  type BoutiqueProduct,
  type GarmentCategoryId,
} from "./catalog";
import { createSampleAppearance } from "./sample-products";

interface EngineCallbacks {
  onProductSelected: (product: BoutiqueProduct | null) => void;
  onFittingRoomNearby: (nearby: boolean) => void;
  onCashierNearby?: (nearby: boolean) => void;
  /** Pembeli menekan Enter di dekat kasir atau mengeklik meja kasir. */
  onCashierRequested?: () => void;
  onError: (message: string) => void;
  onLookModeChange?: (locked: boolean) => void;
}

interface InternalProduct {
  data: BoutiqueProduct;
  instance: GarmentInstance;
}

interface CameraFlight {
  startedAt: number;
  duration: number;
  fromPosition: THREE.Vector3;
  toPosition: THREE.Vector3;
  fromYaw: number;
  fromPitch: number;
  toYaw: number;
  toPitch: number;
}

const EYE_HEIGHT = 1.65;
const PLAYER_RADIUS = 0.3;
const WALK_SPEED = 2.35;
const FAST_WALK_SPEED = 3.5;
const LOOK_SENSITIVITY = 0.003;
const MAX_PITCH = Math.PI * 0.47;
const PRODUCT_INTERACTION_RADIUS = 2;
const WALK_CYCLE_DISTANCE = 1.55;
const TURN_SPEED = 1.9; // radian per detik saat Q/E ditahan
const FAST_TURN_SPEED = 2.6;
const MOVEMENT_KEYS = ["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright"];

function getViewAngles(position: THREE.Vector3, target: THREE.Vector3): { yaw: number; pitch: number } {
  const direction = target.clone().sub(position).normalize();
  return {
    yaw: Math.atan2(-direction.x, -direction.z),
    pitch: Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
  };
}

export const MAIN_VIEW = {
  position: new THREE.Vector3(0, EYE_HEIGHT, 6.6),
  target: new THREE.Vector3(0, 1.55, -4.2),
};

export class BoutiqueEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.05, 260);
  private readonly room: BoutiqueRoom;
  private readonly scenic: ScenicWindowView;
  private readonly racks: DisplayRacks;
  private readonly banner: StoreBrandBanner;
  private readonly obstacles: THREE.Box3[];
  private readonly basket: ShoppingBasket;
  private readonly loader = new GarmentLoader();
  private readonly products = new Map<string, InternalProduct>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly clock = new THREE.Clock();
  private readonly resizeObserver: ResizeObserver;
  private readonly themeObserver: MutationObserver;
  private readonly motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly popAnimations = new Map<string, { startedAt: number; targetScale: THREE.Vector3 }>();
  private flight: CameraFlight | null = null;
  private reducedMotion = this.motionQuery.matches;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private hoverMaterials: THREE.MeshStandardMaterial[] = [];
  private hoverEmissive = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; intensity: number }>();
  private readonly pressedKeys = new Set<string>();
  /** Masukan analog joystick sentuh: x = geser kanan, y = maju; panjang vektor 0..1. */
  private readonly stickInput = new THREE.Vector2();
  private readonly walkVelocity = new THREE.Vector3();
  private readonly pointerDown = new THREE.Vector2();
  private readonly lastPointer = new THREE.Vector2();
  private activePointerId: number | null = null;
  private dragDistance = 0;
  private pointerLocked = false;
  private ignoreSelectionUntil = 0;
  private nextHoverPickAt = 0;
  private nextRangeCheckAt = 0;
  private readonly crosshair: HTMLDivElement;
  private yaw = 0;
  private pitch = 0;
  private walkPhase = 0;
  private walkMotion = 0;
  private fittingRoomNearby = false;
  private cashierNearby = false;
  private frameId = 0;
  private disposed = false;
  private warmupResolve: (() => void) | null = null;
  private warmupStableFrames = 0;
  private lastTickAt = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.cursor = "grab";
    container.appendChild(this.renderer.domElement);
    this.crosshair = document.createElement("div");
    this.crosshair.className = "boutique-crosshair";
    this.crosshair.setAttribute("aria-hidden", "true");
    this.crosshair.hidden = true;
    container.appendChild(this.crosshair);

    this.setView(MAIN_VIEW.position, MAIN_VIEW.target);
    this.scenic = new ScenicWindowView(this.scene);
    this.room = new BoutiqueRoom(this.scene);
    this.racks = new DisplayRacks(this.scene);
    this.banner = new StoreBrandBanner(this.scene);
    const halfWidth = BOUTIQUE_DIMENSIONS.width * 0.5 - 0.08;
    const halfDepth = BOUTIQUE_DIMENSIONS.depth * 0.5 - 0.08;
    const height = BOUTIQUE_DIMENSIONS.height;
    const wallBoxes = [
      new THREE.Box3(new THREE.Vector3(-halfWidth - 0.24, 0, -halfDepth - 0.24), new THREE.Vector3(-halfWidth, height, halfDepth + 0.24)),
      new THREE.Box3(new THREE.Vector3(halfWidth, 0, -halfDepth - 0.24), new THREE.Vector3(halfWidth + 0.24, height, halfDepth + 0.24)),
      new THREE.Box3(new THREE.Vector3(-halfWidth, 0, -halfDepth - 0.24), new THREE.Vector3(halfWidth, height, -halfDepth)),
      new THREE.Box3(new THREE.Vector3(-halfWidth, 0, halfDepth), new THREE.Vector3(halfWidth, height, halfDepth + 0.24)),
    ];
    this.obstacles = [...this.room.getCollisionBoxes(), ...this.racks.getCollisionBoxes(), ...wallBoxes];
    this.scene.add(this.camera);
    this.basket = new ShoppingBasket(this.camera, this.scene);
    this.setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.resize();
    this.themeObserver = new MutationObserver(this.syncTheme);
    this.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    this.motionQuery.addEventListener("change", this.onMotionPreference);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    window.addEventListener("blur", this.clearInput);
    container.addEventListener("keydown", this.onKeyDown);
    container.addEventListener("keyup", this.onKeyUp);
    container.addEventListener("blur", this.clearInput);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.addEventListener("pointerleave", this.onPointerLeave);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    document.addEventListener("pointerlockerror", this.onPointerLockError);
    this.startLoop();
    // Coba langsung masuk mode FPS: berhasil bila engine dibuat dari gesture
    // (mis. klik "Masuk simulasi"); browser menolak diam-diam kalau bukan gesture.
    this.requestLookLock();
  }

  private readonly resize = (): void => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(width, height, false);
  };

  private readonly syncTheme = (): void => {
    this.setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  };

  private readonly onMotionPreference = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    if (event.matches) {
      this.flight = null;
      this.walkVelocity.set(0, 0, 0);
      this.walkMotion = 0;
      this.camera.position.y = EYE_HEIGHT;
      this.camera.rotation.z = 0;
    }
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInput();
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    } else {
      this.clock.getDelta();
      this.startLoop();
    }
  };

  private readonly onContextLost = (event: Event): void => {
    event.preventDefault();
    this.callbacks.onError("Konteks WebGL terputus. Muat ulang halaman untuk memulihkan tampilan butik.");
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (key === "enter" && this.cashierNearby && !event.repeat) {
      event.preventDefault();
      this.pressedKeys.clear();
      this.callbacks.onCashierRequested?.();
      return;
    }
    if (key === "shift") {
      this.pressedKeys.add(key);
      return;
    }
    if (!MOVEMENT_KEYS.includes(key)) return;
    event.preventDefault();
    this.pressedKeys.add(key);
    this.flight = null;
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (key !== "shift" && !MOVEMENT_KEYS.includes(key)) return;
    event.preventDefault();
    this.pressedKeys.delete(key);
  };

  private readonly clearInput = (): void => {
    this.pressedKeys.clear();
    this.walkVelocity.set(0, 0, 0);
    if (this.activePointerId !== null && this.renderer.domElement.hasPointerCapture(this.activePointerId)) {
      this.renderer.domElement.releasePointerCapture(this.activePointerId);
    }
    this.activePointerId = null;
    this.exitLookLock();
    this.setHovered(null);
  };

  private updatePointer(event: PointerEvent): void {
    const bounds = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
    );
  }

  private applyLook(deltaX: number, deltaY: number): void {
    const nextYaw = this.yaw - deltaX * LOOK_SENSITIVITY;
    if (!this.basketCollides(this.camera.position.x, this.camera.position.z, nextYaw)) {
      this.yaw = nextYaw;
    }
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - deltaY * LOOK_SENSITIVITY,
      -MAX_PITCH,
      MAX_PITCH,
    );
    this.applyCameraRotation();
  }

  private requestLookLock(): void {
    const canvas = this.renderer.domElement;
    if (document.pointerLockElement === canvas) return;
    const request = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
    void request?.catch?.(() => {
      // Pointer lock bisa ditolak browser (butuh gesture/fokus); drag tetap jadi fallback.
    });
  }

  enterLookMode(): void {
    this.container.focus({ preventScroll: true });
    this.requestLookLock();
  }

  exitLookMode(): void {
    this.exitLookLock();
  }

  setOverlayOpen(open: boolean): void {
    if (open) this.exitLookLock();
  }

  private exitLookLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
  }

  private readonly onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    this.callbacks.onLookModeChange?.(locked);
    this.crosshair.hidden = !locked;
    if (locked) {
      if (this.activePointerId !== null && this.renderer.domElement.hasPointerCapture(this.activePointerId)) {
        this.renderer.domElement.releasePointerCapture(this.activePointerId);
      }
      this.activePointerId = null;
      this.ignoreSelectionUntil = performance.now() + 220;
      this.pointer.set(0, 0);
      // Fokus balik ke viewport; kalau tidak, keyboard masih "nyangkut" di tombol
      // overlay (kartu produk) sehingga W A S D tidak sampai ke engine.
      this.container.focus({ preventScroll: true });
      this.renderer.domElement.style.cursor = "none";
      const id = this.pickProduct();
      if (id !== this.hoveredId) this.setHovered(id);
    } else {
      this.renderer.domElement.style.cursor = "grab";
      this.setHovered(null);
    }
  };

  private readonly onPointerLockError = (): void => {
    this.pointerLocked = false;
    this.callbacks.onLookModeChange?.(false);
    this.crosshair.hidden = true;
    this.renderer.domElement.style.cursor = "grab";
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || this.activePointerId !== null) return;
    this.flight = null;
    this.container.focus({ preventScroll: true });
    if (this.pointerLocked) return;
    this.pointerDown.set(event.clientX, event.clientY);
    this.lastPointer.copy(this.pointerDown);
    this.dragDistance = 0;
    this.activePointerId = event.pointerId;
    this.renderer.domElement.setPointerCapture(event.pointerId);
    this.updatePointer(event);
    const overProduct = this.pickProduct() !== null;
    this.setHovered(null);
    this.renderer.domElement.style.cursor = "grabbing";
    if (!overProduct) this.requestLookLock();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.pointerLocked) {
      this.pointer.set(0, 0);
      this.applyLook(event.movementX, event.movementY);
      const now = performance.now();
      if (now >= this.nextHoverPickAt) {
        this.nextHoverPickAt = now + 150;
        const id = this.pickProduct();
        if (id !== this.hoveredId) this.setHovered(id);
      }
      return;
    }
    this.updatePointer(event);
    if (this.activePointerId === event.pointerId) {
      const deltaX = event.clientX - this.lastPointer.x;
      const deltaY = event.clientY - this.lastPointer.y;
      this.lastPointer.set(event.clientX, event.clientY);
      this.dragDistance += Math.abs(deltaX) + Math.abs(deltaY);
      this.applyLook(deltaX, deltaY);
      return;
    }
    const id = this.pickProduct();
    if (id !== this.hoveredId) this.setHovered(id);
  };

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (this.pointerLocked) {
      if (event.button !== 0 || performance.now() < this.ignoreSelectionUntil) return;
      this.pointer.set(0, 0);
      const id = this.pickProduct();
      if (!id) {
        if (this.pickCashier()) {
          this.exitLookLock();
          this.callbacks.onCashierRequested?.();
        }
        return;
      }
      this.selectedId = id;
      this.callbacks.onProductSelected(this.products.get(id)?.data ?? null);
      this.exitLookLock();
      return;
    }
    if (this.activePointerId !== event.pointerId) return;
    this.updatePointer(event);
    const isClick =
      this.dragDistance <= 5 &&
      this.pointerDown.distanceTo(new THREE.Vector2(event.clientX, event.clientY)) <= 5;
    this.activePointerId = null;
    if (this.renderer.domElement.hasPointerCapture(event.pointerId)) {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    }
    this.renderer.domElement.style.cursor = "grab";
    if (!isClick) return;
    const id = this.pickProduct();
    if (!id && this.pickCashier()) {
      this.callbacks.onCashierRequested?.();
      return;
    }
    this.selectedId = id;
    const product = id ? this.products.get(id)?.data ?? null : null;
    this.callbacks.onProductSelected(product);
  };

  private readonly onPointerCancel = (): void => {
    this.clearInput();
  };

  private readonly onPointerLeave = (): void => {
    if (!this.pointerLocked && this.activePointerId === null) this.setHovered(null);
  };

  private pickCashier(): boolean {
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.raycaster.far = 4.5;
    return this.raycaster.intersectObject(this.room.cashierCounter.pickRoot, true).length > 0;
  }

  private pickProduct(): string | null {
    if (!this.products.size) return null;
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.raycaster.far = PRODUCT_INTERACTION_RADIUS;
    const roots = [...this.products.values()].map((product) => product.instance.object);
    const hit = this.raycaster.intersectObjects(roots, true)[0];
    if (!hit) return null;
    let object: THREE.Object3D | null = hit.object;
    while (object) {
      if (typeof object.userData.productId === "string") return object.userData.productId;
      object = object.parent;
    }
    return null;
  }

  private setHovered(id: string | null): void {
    this.clearHover();
    this.hoveredId = id;
    if (!this.pointerLocked) this.renderer.domElement.style.cursor = id ? "pointer" : "grab";
    if (!id) return;
    const object = this.products.get(id)?.instance.object;
    object?.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial) || !material.userData.virtualyFabric) continue;
        this.hoverMaterials.push(material);
        this.hoverEmissive.set(material, { color: material.emissive.clone(), intensity: material.emissiveIntensity });
        material.emissive.set("#4169E1");
        material.emissiveIntensity = 0.075;
      }
    });
  }

  private clearHover(): void {
    for (const material of this.hoverMaterials) {
      const original = this.hoverEmissive.get(material);
      if (!original) continue;
      material.emissive.copy(original.color);
      material.emissiveIntensity = original.intensity;
    }
    this.hoverMaterials = [];
    this.hoverEmissive.clear();
    this.hoveredId = null;
  }

  private applyCameraRotation(): void {
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
  }

  private setView(position: THREE.Vector3, target: THREE.Vector3): void {
    const angles = getViewAngles(position, target);
    this.camera.position.copy(position);
    this.camera.position.y = EYE_HEIGHT;
    this.yaw = angles.yaw;
    this.pitch = angles.pitch;
    this.applyCameraRotation();
  }

  private updateMovement(delta: number): void {
    // Q menoleh ke kiri, E ke kanan; arahnya sama dengan menggeser mouse.
    const turnInput = Number(this.pressedKeys.has("q")) - Number(this.pressedKeys.has("e"));
    if (turnInput !== 0) {
      const turnSpeed = this.pressedKeys.has("shift") ? FAST_TURN_SPEED : TURN_SPEED;
      const nextYaw = this.yaw + turnInput * turnSpeed * delta;
      if (!this.basketCollides(this.camera.position.x, this.camera.position.z, nextYaw)) {
        this.yaw = nextYaw;
        this.applyCameraRotation();
      }
    }
    const forwardInput =
      Number(this.pressedKeys.has("w") || this.pressedKeys.has("arrowup")) -
      Number(this.pressedKeys.has("s") || this.pressedKeys.has("arrowdown")) +
      this.stickInput.y;
    const sideInput =
      Number(this.pressedKeys.has("d") || this.pressedKeys.has("arrowright")) -
      Number(this.pressedKeys.has("a") || this.pressedKeys.has("arrowleft")) +
      this.stickInput.x;
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let desiredX = forwardInput * forwardX + sideInput * rightX;
    let desiredZ = forwardInput * forwardZ + sideInput * rightZ;
    const inputLength = Math.hypot(desiredX, desiredZ);
    const speed = this.pressedKeys.has("shift") ? FAST_WALK_SPEED : WALK_SPEED;
    if (inputLength > 0) {
      // Keyboard selalu bernilai penuh; joystick yang didorong sebagian berjalan lebih pelan.
      const strength = Math.min(1, inputLength);
      desiredX = (desiredX / inputLength) * speed * strength;
      desiredZ = (desiredZ / inputLength) * speed * strength;
    }
    const responsiveness = inputLength > 0 ? 10 : 14;
    this.walkVelocity.set(
      THREE.MathUtils.damp(this.walkVelocity.x, desiredX, responsiveness, delta),
      0,
      THREE.MathUtils.damp(this.walkVelocity.z, desiredZ, responsiveness, delta),
    );
    const previousX = this.camera.position.x;
    const previousZ = this.camera.position.z;
    this.moveWithCollisions(this.walkVelocity.x * delta, this.walkVelocity.z * delta, true);

    const distanceMoved = Math.hypot(this.camera.position.x - previousX, this.camera.position.z - previousZ);
    const actualSpeed = delta > 0 ? distanceMoved / delta : 0;
    const targetMotion = this.reducedMotion ? 0 : THREE.MathUtils.clamp(actualSpeed / WALK_SPEED, 0, 1);
    this.walkMotion = THREE.MathUtils.damp(this.walkMotion, targetMotion, 12, delta);
    this.walkPhase = (this.walkPhase + distanceMoved * ((Math.PI * 2) / WALK_CYCLE_DISTANCE)) % (Math.PI * 2);
    this.camera.position.y = EYE_HEIGHT;
    this.camera.rotation.z = 0;
  }

  private moveWithCollisions(deltaX: number, deltaZ: number, stopVelocity: boolean): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / 0.12));
    const stepX = deltaX / steps;
    const stepZ = deltaZ / steps;
    const xLimit = BOUTIQUE_DIMENSIONS.width * 0.5 - 0.1 - PLAYER_RADIUS;
    const zLimit = BOUTIQUE_DIMENSIONS.depth * 0.5 - 0.1 - PLAYER_RADIUS;

    for (let index = 0; index < steps; index += 1) {
      const nextX = THREE.MathUtils.clamp(this.camera.position.x + stepX, -xLimit, xLimit);
      if (!this.collides(nextX, this.camera.position.z)) {
        this.camera.position.x = nextX;
      } else if (stopVelocity) {
        this.walkVelocity.x = 0;
      }

      const nextZ = THREE.MathUtils.clamp(this.camera.position.z + stepZ, -zLimit, zLimit);
      if (!this.collides(this.camera.position.x, nextZ)) {
        this.camera.position.z = nextZ;
      } else if (stopVelocity) {
        this.walkVelocity.z = 0;
      }
    }
    this.camera.position.y = EYE_HEIGHT;
  }

  private collides(x: number, z: number): boolean {
    const bodyCollides = this.obstacles.some(
      (box) =>
        x > box.min.x - PLAYER_RADIUS &&
        x < box.max.x + PLAYER_RADIUS &&
        z > box.min.z - PLAYER_RADIUS &&
        z < box.max.z + PLAYER_RADIUS,
    );
    return bodyCollides || this.basketCollides(x, z, this.yaw);
  }

  private basketCollides(x: number, z: number, yaw: number): boolean {
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const centerX = x + BASKET_COLLISION.offsetX * cosine + BASKET_COLLISION.offsetZ * sine;
    const centerZ = z - BASKET_COLLISION.offsetX * sine + BASKET_COLLISION.offsetZ * cosine;
    const bottom = EYE_HEIGHT + BASKET_COLLISION.offsetY + BASKET_COLLISION.minLocalY;
    const top = EYE_HEIGHT + BASKET_COLLISION.offsetY + BASKET_COLLISION.maxLocalY;
    const radiusSquared = BASKET_COLLISION.radius ** 2;

    return this.obstacles.some((box) => {
      if (top < box.min.y || bottom > box.max.y) return false;
      const closestX = THREE.MathUtils.clamp(centerX, box.min.x, box.max.x);
      const closestZ = THREE.MathUtils.clamp(centerZ, box.min.z, box.max.z);
      const distanceX = centerX - closestX;
      const distanceZ = centerZ - closestZ;
      return distanceX * distanceX + distanceZ * distanceZ < radiusSquared;
    });
  }

  private isProductWithinReach(object: THREE.Object3D): boolean {
    const bounds = new THREE.Box3().setFromObject(object);
    return bounds.distanceToPoint(this.camera.position) <= PRODUCT_INTERACTION_RADIUS;
  }

  private updateSelectedRange(): void {
    if (!this.selectedId) return;
    const now = performance.now();
    if (now < this.nextRangeCheckAt) return;
    this.nextRangeCheckAt = now + 200;
    const product = this.products.get(this.selectedId);
    if (product && this.isProductWithinReach(product.instance.object)) return;
    this.selectedId = null;
    this.callbacks.onProductSelected(null);
  }

  private updateCashierProximity(): void {
    const distance = Math.hypot(
      this.camera.position.x - CASHIER_INTERACTION.x,
      this.camera.position.z - CASHIER_INTERACTION.z,
    );
    this.room.cashierCounter.setPlayerAtCounter(distance <= 0.9);
    const nearby = distance <= CASHIER_INTERACTION.radius;
    if (!nearby && this.basket.isDocked) this.basket.undock();
    if (nearby === this.cashierNearby) return;
    this.cashierNearby = nearby;
    this.callbacks.onCashierNearby?.(nearby);
  }

  /** Tampilkan penanda arah ke kasir bila keranjang berisi. */
  setCartCount(count: number): void {
    this.room.cashierCounter.setBeaconVisible(count > 0);
  }

  walkToCashier(): void {
    this.flyTo(CASHIER_VIEW.position, CASHIER_VIEW.target);
  }

  /** Taruh keranjang di meja kasir saat modal checkout dibuka. */
  placeBasketAtCashier(): void {
    const dock = this.room.cashierCounter.getBasketDock();
    this.basket.dockAt(dock.position, dock.quaternion);
  }

  takeBasketBack(): void {
    this.basket.undock();
  }

  /** Setelah lunas: keranjang dikosongkan, kantong belanja muncul, Virty merayakan. */
  celebratePurchase(): void {
    this.basket.setContents([]);
    this.basket.undock();
    this.room.cashierCounter.celebrate(this.reducedMotion);
    this.room.cashierCounter.setBeaconVisible(false);
  }

  private updateFittingRoomProximity(): void {
    const distance = Math.hypot(
      this.camera.position.x - FITTING_ROOM_INTERACTION.x,
      this.camera.position.z - FITTING_ROOM_INTERACTION.z,
    );
    const nearby = distance <= FITTING_ROOM_INTERACTION.radius;
    if (nearby === this.fittingRoomNearby) return;
    this.fittingRoomNearby = nearby;
    this.callbacks.onFittingRoomNearby(nearby);
  }

  private async addProduct(product: BoutiqueProduct): Promise<void> {
    if (this.disposed) throw new Error("Butik sudah ditutup.");
    if (this.products.has(product.id)) throw new Error("ID produk sudah digunakan di rak.");
    if (this.racks.getCategoryCount(product.category) >= MAX_PRODUCTS_PER_CATEGORY) {
      throw new Error(
        `Rak ${CATEGORY_BY_ID[product.category].label} sudah penuh. Maksimal ${MAX_PRODUCTS_PER_CATEGORY} produk untuk kategori ini.`,
      );
    }
    const instance = await this.loader.create(product.category, product.appearance);
    if (this.disposed) {
      instance.dispose();
      return;
    }
    try {
      this.racks.addProduct(product.category, product.id, instance.object);
    } catch (error) {
      instance.dispose();
      throw error;
    }
    instance.object.traverse((object) => {
      object.userData.productId = product.id;
    });
    this.products.set(product.id, { data: product, instance });

    const targetScale = instance.object.scale.clone();
    if (!this.reducedMotion) {
      instance.object.scale.setScalar(0.001);
      this.popAnimations.set(product.id, { startedAt: performance.now(), targetScale });
    }
  }

  async addUploadedProduct(
    input: Omit<BoutiqueProduct, "id" | "isSample">,
  ): Promise<BoutiqueProduct> {
    const product: BoutiqueProduct = {
      ...input,
      id: `product-${crypto.randomUUID()}`,
      isSample: false,
    };
    await this.addProduct(product);
    this.flyToCategory(product.category);
    this.selectedId = product.id;
    this.callbacks.onProductSelected(product);
    return product;
  }

  private clearSampleProducts(): void {
    for (const [productId, product] of [...this.products]) {
      if (product.data.isSample) this.removeProduct(productId);
    }
  }

  private async loadProductsWithReport(items: readonly BoutiqueProduct[]): Promise<AssetLoadReport> {
    const results = await Promise.allSettled(
      items.map(async (product) => {
        await this.addProduct(product);
      }),
    );
    const report: AssetLoadReport = { loaded: 0, failed: [] };
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        report.loaded += 1;
        return;
      }
      const product = items[index];
      report.failed.push({
        category: product.category,
        file: CATEGORY_BY_ID[product.category].file,
        message: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
    });
    return report;
  }

  async loadSampleCollection(): Promise<AssetLoadReport> {
    this.clearSampleProducts();
    const samples: BoutiqueProduct[] = GARMENT_CATEGORIES.map((category) => ({
      id: `sample-${category.id}`,
      name: category.sampleName,
      category: category.id,
      price: category.samplePrice,
      stock: 8,
      sizes: "S–XL",
      appearance: createSampleAppearance(category),
      isSample: true,
    }));
    return this.loadProductsWithReport(samples);
  }

  async restoreUploadedProducts(products: readonly BoutiqueProduct[]): Promise<AssetLoadReport> {
    const items = products
      .filter((product) => !this.products.has(product.id))
      .map((product) => ({ ...product, isSample: false }));
    if (items.length === 0) return { loaded: 0, failed: [] };
    return this.loadProductsWithReport(items);
  }

  getProductCount(): number {
    return this.products.size;
  }

  // Compile shaders in parallel, upload textures/shadow maps with one hidden
  // frame, then wait until the live render loop sustains smooth frames. The
  // veil lifts on measured evidence, not on a timer or a gimmick animation.
  async warmup(): Promise<void> {
    if (this.disposed) return;
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
    await new Promise<void>((resolve) => {
      const finish = () => {
        window.clearTimeout(cap);
        this.warmupResolve = null;
        this.warmupStableFrames = 0;
        resolve();
      };
      // Safety cap so a slow device never traps the user behind the veil.
      const cap = window.setTimeout(finish, 4000);
      this.warmupResolve = finish;
    });
  }

  addProductToCart(productId: string): void {
    const product = this.products.get(productId);
    if (!product) throw new Error("Produk tidak ditemukan di rak.");
    if (!this.isProductWithinReach(product.instance.object)) {
      throw new Error(`Dekati produk hingga maksimal ${PRODUCT_INTERACTION_RADIUS} meter untuk memasukkannya ke keranjang.`);
    }
    this.basket.add(product.data, product.instance.object, this.reducedMotion);
  }

  syncCart(items: readonly BoutiqueProduct[]): void {
    this.basket.setContents(items);
  }

  removeProduct(productId: string): void {
    const product = this.products.get(productId);
    if (!product) return;
    if (this.selectedId === productId) this.selectedId = null;
    if (this.hoveredId === productId) this.clearHover();
    this.racks.removeProduct(productId);
    product.instance.dispose();
    this.products.delete(productId);
    this.popAnimations.delete(productId);
    this.callbacks.onProductSelected(null);
  }

  clearProducts(): void {
    this.selectedId = null;
    this.clearHover();
    for (const product of this.products.values()) product.instance.dispose();
    this.products.clear();
    this.popAnimations.clear();
    this.racks.clear();
    this.callbacks.onProductSelected(null);
  }

  /** Joystick sentuh: x = kanan (+) / kiri (-), y = maju (+) / mundur (-). */
  setMoveInput(x: number, y: number): void {
    this.stickInput.set(x, y);
    if (this.stickInput.lengthSq() > 1) this.stickInput.normalize();
    if (this.stickInput.lengthSq() > 0) this.flight = null;
  }

  flyToMain(): void {
    this.flyTo(MAIN_VIEW.position, MAIN_VIEW.target);
  }

  flyToCategory(category: GarmentCategoryId): void {
    const view = this.racks.getView(category);
    this.flyTo(view.position, view.target);
  }

  private flyTo(position: THREE.Vector3, target: THREE.Vector3): void {
    this.pressedKeys.clear();
    this.walkVelocity.set(0, 0, 0);
    if (this.reducedMotion) {
      this.setView(position, target);
      return;
    }
    const angles = getViewAngles(position, target);
    this.flight = {
      startedAt: performance.now(),
      duration: 900,
      fromPosition: this.camera.position.clone(),
      toPosition: position.clone(),
      fromYaw: this.yaw,
      fromPitch: this.pitch,
      toYaw: angles.yaw,
      toPitch: angles.pitch,
    };
  }

  private updateFlight(now: number): void {
    if (!this.flight) return;
    const progress = THREE.MathUtils.clamp((now - this.flight.startedAt) / this.flight.duration, 0, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const destinationX = THREE.MathUtils.lerp(this.flight.fromPosition.x, this.flight.toPosition.x, eased);
    const destinationZ = THREE.MathUtils.lerp(this.flight.fromPosition.z, this.flight.toPosition.z, eased);
    this.moveWithCollisions(
      destinationX - this.camera.position.x,
      destinationZ - this.camera.position.z,
      false,
    );
    const yawDelta = Math.atan2(
      Math.sin(this.flight.toYaw - this.flight.fromYaw),
      Math.cos(this.flight.toYaw - this.flight.fromYaw),
    );
    const nextYaw = this.flight.fromYaw + yawDelta * eased;
    if (!this.basketCollides(this.camera.position.x, this.camera.position.z, nextYaw)) {
      this.yaw = nextYaw;
    }
    this.pitch = THREE.MathUtils.lerp(this.flight.fromPitch, this.flight.toPitch, eased);
    this.applyCameraRotation();
    if (progress >= 1) this.flight = null;
  }

  private updatePopAnimations(now: number): void {
    for (const [id, animation] of this.popAnimations) {
      const product = this.products.get(id);
      if (!product) {
        this.popAnimations.delete(id);
        continue;
      }
      const progress = THREE.MathUtils.clamp((now - animation.startedAt) / 420, 0, 1);
      const eased = 1 - (1 - progress) ** 3;
      product.instance.object.scale.set(
        THREE.MathUtils.lerp(0.001, animation.targetScale.x, eased),
        THREE.MathUtils.lerp(0.001, animation.targetScale.y, eased),
        THREE.MathUtils.lerp(0.001, animation.targetScale.z, eased),
      );
      if (progress >= 1) this.popAnimations.delete(id);
    }
  }

  /** Desain 3D khusus lapak: dipanggil saat masuk toko dan saat pemilik mengubah desain. */
  applyStoreTheme(theme: StoreTheme, storeName: string): void {
    if (this.disposed) return;
    this.room.applyStoreTheme(theme);
    this.racks.setFrameColor(theme.rackColor);
    this.scenic.setScenery(theme.windowView);
    void this.banner.setContent({
      storeName,
      tagline: theme.tagline,
      accentColor: theme.accentColor,
      logoUrl: theme.logoUrl,
    });
  }

  private setTheme(theme: ResolvedTheme): void {
    this.room.setTheme(theme);
    this.scenic.setTheme(theme);
    this.renderer.toneMappingExposure = theme === "dark" ? 0.98 : 1.05;
  }

  private startLoop(): void {
    if (this.disposed || document.hidden || this.frameId) return;
    this.clock.getDelta();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frameId = 0;
    if (this.disposed || document.hidden) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.updateFlight(now);
    this.updateMovement(delta);
    this.updateSelectedRange();
    this.updateFittingRoomProximity();
    this.updateCashierProximity();
    this.updatePopAnimations(now);
    this.room.update(this.camera.position, delta);
    this.basket.update(now, this.walkPhase, this.walkMotion);
    this.scenic.update(now / 1000, this.reducedMotion);
    this.renderer.render(this.scene, this.camera);
    if (this.warmupResolve) {
      const frameMs = this.lastTickAt ? now - this.lastTickAt : Infinity;
      this.warmupStableFrames = frameMs <= 25 ? this.warmupStableFrames + 1 : 0;
      // Ten consecutive smooth frames (~1/6 s) prove the scene renders fluidly.
      if (this.warmupStableFrames >= 10) this.warmupResolve();
    }
    this.lastTickAt = now;
    this.frameId = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.warmupResolve?.();
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.resizeObserver.disconnect();
    this.themeObserver.disconnect();
    this.motionQuery.removeEventListener("change", this.onMotionPreference);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    window.removeEventListener("blur", this.clearInput);
    this.container.removeEventListener("keydown", this.onKeyDown);
    this.container.removeEventListener("keyup", this.onKeyUp);
    this.container.removeEventListener("blur", this.clearInput);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.removeEventListener("pointerleave", this.onPointerLeave);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    document.removeEventListener("pointerlockchange", this.onPointerLockChange);
    document.removeEventListener("pointerlockerror", this.onPointerLockError);
    this.exitLookLock();
    this.crosshair.remove();
    this.clearProducts();
    this.basket.dispose();
    this.loader.dispose();
    this.racks.dispose();
    this.banner.dispose();
    this.room.dispose();
    this.scenic.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
