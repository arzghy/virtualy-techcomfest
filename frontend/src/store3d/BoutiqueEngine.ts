import * as THREE from "three";
import type { ResolvedTheme } from "@/lib/theme";
import { BOUTIQUE_DIMENSIONS, BoutiqueRoom, FITTING_ROOM_INTERACTION, FITTING_ROOM_VIEW } from "./BoutiqueRoom";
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
  /** Aktif saat avatar berjalan otomatis atau mengambil pakaian otomatis (input dikunci). */
  onAutoAnimationChange?: (active: boolean) => void;
}

interface InternalProduct {
  data: BoutiqueProduct;
  instance: GarmentInstance;
}

interface AutoWalk {
  /** Waypoint hasil pathfinding (x, z dunia) yang diikuti dengan berjalan kaki. */
  path: THREE.Vector2[];
  index: number;
  goal: THREE.Vector2;
  lookAt: THREE.Vector3;
  onArrive?: () => void;
  turning: boolean;
  stuckFor: number;
  replans: number;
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

type KeyAction = "forward" | "backward" | "left" | "right" | "turnLeft" | "turnRight" | "sprint";

interface HeldKey {
  token: string;
  key: string;
  action: KeyAction;
}

const KEY_ACTIONS: Record<string, KeyAction> = {
  w: "forward",
  arrowup: "forward",
  s: "backward",
  arrowdown: "backward",
  a: "left",
  arrowleft: "left",
  d: "right",
  arrowright: "right",
  q: "turnLeft",
  e: "turnRight",
  shift: "sprint",
};

const CODE_ACTIONS: Record<string, KeyAction> = {
  KeyW: "forward",
  ArrowUp: "forward",
  Numpad8: "forward",
  KeyS: "backward",
  ArrowDown: "backward",
  Numpad2: "backward",
  KeyA: "left",
  ArrowLeft: "left",
  Numpad4: "left",
  KeyD: "right",
  ArrowRight: "right",
  Numpad6: "right",
  KeyQ: "turnLeft",
  KeyE: "turnRight",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
};

const INTERRUPT_KEYS = new Set(["alt", "altgraph", "meta", "contextmenu", "f10"]);

// Grid navigasi untuk berjalan otomatis (Virty / tombol "Jalan ke ...").
// Margin 0,85 m memberi ruang aman untuk keranjang di tangan sekaligus menutup
// celah sempit antar rak tengah agar rute selalu memutar lewat lorong yang lega.
const NAV_CELL = 0.25;
const NAV_MARGIN = 0.85;
const NAV_MIN_X = -(BOUTIQUE_DIMENSIONS.width * 0.5 - 0.1 - PLAYER_RADIUS);
const NAV_MAX_X = -NAV_MIN_X;
const NAV_MIN_Z = -(BOUTIQUE_DIMENSIONS.depth * 0.5 - 0.1 - PLAYER_RADIUS);
const NAV_MAX_Z = -NAV_MIN_Z;
const NAV_COLS = Math.ceil((NAV_MAX_X - NAV_MIN_X) / NAV_CELL);
const NAV_ROWS = Math.ceil((NAV_MAX_Z - NAV_MIN_Z) / NAV_CELL);

function getViewAngles(position: THREE.Vector3, target: THREE.Vector3): { yaw: number; pitch: number } {
  const direction = target.clone().sub(position).normalize();
  return {
    yaw: Math.atan2(-direction.x, -direction.z),
    pitch: Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)),
  };
}

interface GarmentSway {
  phase: number;
  baseZ: number;
  baseY: number;
  /** 0..1, naik saat pembeli lewat dekat lalu meluruh. */
  kick: number;
}

const SWAY_BRUSH_RADIUS = 1.1;
const swayProbe = new THREE.Vector3();

export const MAIN_VIEW = {
  position: new THREE.Vector3(0, EYE_HEIGHT, 6.6),
  target: new THREE.Vector3(0, 1.55, -4.2),
};

/** Titik berdiri saat "jalan ke pintu masuk": sedikit di depan dinding entrance. */
const ENTRANCE_STAND = new THREE.Vector3(0, EYE_HEIGHT, 6.3);

export interface BoutiqueEngineOptions {
  embedded?: boolean;
  initialView?: { position: THREE.Vector3; target: THREE.Vector3 };
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || Boolean(target.closest("input, textarea, select")))
  );
}

export class BoutiqueEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly embedded: boolean;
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
  private autoWalk: AutoWalk | null = null;
  private autoSequenceActive = false;
  private autoAnimatingReported = false;
  private navBlocked: Uint8Array | null = null;
  private reducedMotion = this.motionQuery.matches;
  private hoveredId: string | null = null;
  private selectedId: string | null = null;
  private hoverMaterials: THREE.MeshStandardMaterial[] = [];
  private hoverEmissive = new Map<THREE.MeshStandardMaterial, { color: THREE.Color; intensity: number }>();
  private readonly heldKeys = new Map<string, HeldKey>();
  /** Masukan analog joystick sentuh: x = geser kanan, y = maju; panjang vektor 0..1. */
  private readonly stickInput = new THREE.Vector2();
  private readonly walkVelocity = new THREE.Vector3();
  private readonly pointerDown = new THREE.Vector2();
  private readonly lastPointer = new THREE.Vector2();
  private activePointerId: number | null = null;
  private dragDistance = 0;
  private pointerLocked = false;
  private overlayOpen = false;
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

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    options: BoutiqueEngineOptions = {},
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.embedded = Boolean(options.embedded);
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

    const initialView = options.initialView ?? MAIN_VIEW;
    this.setView(initialView.position, initialView.target);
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
    document.addEventListener("focusin", this.onFocusIn);
    window.addEventListener("blur", this.clearInput);
    window.addEventListener("pagehide", this.clearInput);
    window.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.addEventListener("lostpointercapture", this.onLostPointerCapture);
    this.renderer.domElement.addEventListener("pointerleave", this.onPointerLeave);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);
    document.addEventListener("pointerlockchange", this.onPointerLockChange);
    document.addEventListener("pointerlockerror", this.onPointerLockError);
    this.startLoop();
    // Lepas pointer lock yatim (mis. dari canvas lama saat remount / navigasi balik)
    // agar kursor tidak terkunci ke elemen yang sudah dibuang.
    if (document.pointerLockElement && !document.pointerLockElement.isConnected) {
      document.exitPointerLock();
    }
    if (!this.embedded) {
      // Fokuskan viewport agar WASD/panah/Q/E langsung aktif tanpa harus klik atau lepas kursor dulu.
      // Mode FPS masuk bersih saat pengguna mengeklik kanvas (menghindari race pointer lock saat mount/StrictMode).
      this.container.focus({ preventScroll: true });
    }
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

  isAutoAnimating(): boolean {
    return this.autoWalk !== null || this.autoSequenceActive;
  }

  private syncAutoAnimationState(): void {
    const active = this.isAutoAnimating();
    if (active === this.autoAnimatingReported) return;
    this.autoAnimatingReported = active;
    if (active) {
      this.clearMovementKeys();
      this.releaseActivePointer();
      this.exitLookLock();
      this.setHovered(null);
      this.renderer.domElement.style.cursor = "default";
    } else if (!this.pointerLocked) {
      this.renderer.domElement.style.cursor = this.hoveredId ? "pointer" : "grab";
    }
    this.callbacks.onAutoAnimationChange?.(active);
  }

  private readonly onMotionPreference = (event: MediaQueryListEvent): void => {
    this.reducedMotion = event.matches;
    if (event.matches) {
      const pending = this.autoWalk;
      this.autoWalk = null;
      this.walkVelocity.set(0, 0, 0);
      this.walkMotion = 0;
      this.camera.position.y = EYE_HEIGHT;
      this.camera.rotation.z = 0;
      if (pending) {
        this.setView(new THREE.Vector3(pending.goal.x, EYE_HEIGHT, pending.goal.y), pending.lookAt);
        pending.onArrive?.();
      }
      this.syncAutoAnimationState();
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
    this.callbacks.onError("Konteks WebGL terputus. Muat ulang halaman untuk memulihkan tampilan toko.");
  };

  private readonly onFocusIn = (event: FocusEvent): void => {
    const target = event.target;
    if (isEditableTarget(target) || (target instanceof Node && !this.container.contains(target))) {
      this.clearMovementKeys();
    }
  };

  private readonly onContextMenu = (): void => {
    // Klik kanan / tombol menu konteks dapat menelan keyup; hentikan jalan segera.
    this.clearMovementKeys();
    this.releaseActivePointer();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed || this.overlayOpen) return;
    const key = event.key.toLowerCase();
    // Kunci semua tombol yang dapat membatalkan/mengganggu animasi otomatis.
    if (this.isAutoAnimating()) {
      if (!isEditableTarget(event.target) && (KEY_ACTIONS[key] || key === "enter" || key === "f" || key === "escape")) {
        event.preventDefault();
      }
      return;
    }
    // Saat shortcut/tombol sistem (Alt, Win/Meta, Ctrl) ditekan, bersihkan tombol
    // jalan agar keyup yang ditelan menu/browser tidak membuat avatar berjalan terus.
    if (event.ctrlKey || event.metaKey || event.altKey || INTERRUPT_KEYS.has(key)) {
      this.clearMovementKeys();
      return;
    }
    if (isEditableTarget(event.target)) return;
    if (
      this.embedded &&
      !this.pointerLocked &&
      document.activeElement !== this.container &&
      !this.container.contains(document.activeElement)
    ) {
      return;
    }
    if (key === "enter" && this.cashierNearby && !event.repeat) {
      event.preventDefault();
      this.clearMovementKeys();
      this.callbacks.onCashierRequested?.();
      return;
    }
    if (!event.shiftKey) {
      for (const [id, entry] of this.heldKeys) {
        if (entry.action === "sprint") this.heldKeys.delete(id);
      }
    }
    const action = KEY_ACTIONS[key];
    if (!action) return;
    if (action !== "sprint") event.preventDefault();
    const token = event.code || `key:${key}`;
    this.heldKeys.set(token, { token, key, action });
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    const token = event.code || `key:${key}`;
    const codeAction = event.code ? CODE_ACTIONS[event.code] : undefined;
    let removed = false;
    for (const [id, entry] of this.heldKeys) {
      if (
        entry.token === token ||
        entry.key === key ||
        (codeAction !== undefined && entry.action === codeAction) ||
        (entry.action === "sprint" && !event.shiftKey)
      ) {
        this.heldKeys.delete(id);
        if (entry.action !== "sprint") removed = true;
      }
    }
    if (removed) event.preventDefault();
  };

  private hasKeyAction(action: KeyAction): boolean {
    for (const entry of this.heldKeys.values()) {
      if (entry.action === action) return true;
    }
    return false;
  }

  private clearMovementKeys(): void {
    this.heldKeys.clear();
    if (!this.autoWalk) {
      this.walkVelocity.set(0, 0, 0);
    }
    this.stickInput.set(0, 0);
  }

  private releaseActivePointer(): void {
    if (this.activePointerId !== null) {
      try {
        if (this.renderer.domElement.hasPointerCapture(this.activePointerId)) {
          this.renderer.domElement.releasePointerCapture(this.activePointerId);
        }
      } catch {
        // Abaikan jika browser sudah melepas capture lebih dulu.
      }
      this.activePointerId = null;
    }
    if (!this.pointerLocked) {
      this.renderer.domElement.style.cursor = this.hoveredId ? "pointer" : "grab";
    }
  }

  private readonly clearInput = (): void => {
    this.clearMovementKeys();
    if (!this.isAutoAnimating()) {
      this.walkVelocity.set(0, 0, 0);
    }
    this.releaseActivePointer();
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
    if (this.disposed || this.overlayOpen || this.isAutoAnimating()) return;
    const canvas = this.renderer.domElement;
    if (!canvas.isConnected || document.pointerLockElement === canvas || typeof canvas.requestPointerLock !== "function") {
      return;
    }
    try {
      const request = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      void request?.then?.(
        () => {
          if ((this.disposed || this.overlayOpen || !canvas.isConnected) && document.pointerLockElement === canvas) {
            document.exitPointerLock();
          }
        },
        () => {
          // Pointer lock bisa ditolak browser (butuh gesture/fokus); drag tetap jadi fallback.
        },
      );
    } catch {
      // Abaikan kegagalan sinkron pointer lock; mode seret tetap berfungsi.
    }
  }

  enterLookMode(): void {
    if (this.isAutoAnimating()) return;
    this.container.focus({ preventScroll: true });
    this.requestLookLock();
  }

  exitLookMode(): void {
    this.exitLookLock();
  }

  setOverlayOpen(open: boolean): void {
    const wasOpen = this.overlayOpen;
    this.overlayOpen = open;
    if (open) {
      this.clearMovementKeys();
      this.releaseActivePointer();
      this.exitLookLock();
    } else if (wasOpen && !this.embedded && !this.disposed) {
      this.container.focus({ preventScroll: true });
    }
  }

  private exitLookLock(): void {
    const locked = document.pointerLockElement;
    if (locked === this.renderer.domElement || (locked && !locked.isConnected)) {
      document.exitPointerLock();
    }
  }

  private readonly onPointerLockChange = (): void => {
    if (document.pointerLockElement && !document.pointerLockElement.isConnected) {
      document.exitPointerLock();
      return;
    }
    const wasLocked = this.pointerLocked;
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    this.callbacks.onLookModeChange?.(locked);
    this.crosshair.hidden = !locked;
    if (locked) {
      if (this.disposed || this.overlayOpen) {
        this.exitLookLock();
        return;
      }
      this.releaseActivePointer();
      this.ignoreSelectionUntil = performance.now() + 220;
      this.pointer.set(0, 0);
      // Fokus balik ke viewport; kalau tidak, keyboard masih "nyangkut" di tombol
      // overlay (kartu produk) sehingga W A S D tidak sampai ke engine.
      this.container.focus({ preventScroll: true });
      this.renderer.domElement.style.cursor = "none";
      const id = this.pickProduct();
      if (id !== this.hoveredId) this.setHovered(id);
    } else {
      if (wasLocked) this.clearMovementKeys();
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
    if (event.button !== 0 || this.overlayOpen || this.isAutoAnimating()) return;
    if (document.pointerLockElement && !document.pointerLockElement.isConnected) {
      document.exitPointerLock();
    }
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    if (this.activePointerId !== null) {
      let stillCaptured = false;
      try {
        stillCaptured = this.renderer.domElement.hasPointerCapture(this.activePointerId);
      } catch {
        stillCaptured = false;
      }
      if (stillCaptured) return;
      this.activePointerId = null;
    }
    this.container.focus({ preventScroll: true });
    if (this.pointerLocked) return;
    this.pointerDown.set(event.clientX, event.clientY);
    this.lastPointer.copy(this.pointerDown);
    this.dragDistance = 0;
    this.activePointerId = event.pointerId;
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // Abaikan bila capture ditolak; pointer move/up tetap diproses.
    }
    this.updatePointer(event);
    const overProduct = this.pickProduct() !== null;
    this.setHovered(null);
    this.renderer.domElement.style.cursor = "grabbing";
    if (event.pointerType === "mouse" && !overProduct) this.requestLookLock();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (this.isAutoAnimating()) return;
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
    if (this.isAutoAnimating()) return;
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

  private readonly onLostPointerCapture = (event: PointerEvent): void => {
    if (this.activePointerId !== event.pointerId) return;
    this.activePointerId = null;
    if (!this.pointerLocked) {
      this.renderer.domElement.style.cursor = this.hoveredId ? "pointer" : "grab";
    }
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
    this.camera.position.y = EYE_HEIGHT;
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
    if (this.isAutoAnimating()) {
      // Gerakan dikendalikan animasi otomatis; input manual dikunci hingga selesai.
      this.walkVelocity.set(0, 0, 0);
      if (!this.autoWalk) {
        this.walkMotion = THREE.MathUtils.damp(this.walkMotion, 0, 12, delta);
      }
      this.applyWalkBob();
      return;
    }
    if (
      this.heldKeys.size > 0 &&
      (this.overlayOpen || document.hidden || !document.hasFocus() || isEditableTarget(document.activeElement))
    ) {
      this.clearMovementKeys();
    }
    // Q menoleh ke kiri, E ke kanan; arahnya sama dengan menggeser mouse.
    const turnInput = Number(this.hasKeyAction("turnLeft")) - Number(this.hasKeyAction("turnRight"));
    if (turnInput !== 0) {
      const turnSpeed = this.hasKeyAction("sprint") ? FAST_TURN_SPEED : TURN_SPEED;
      const nextYaw = this.yaw + turnInput * turnSpeed * delta;
      if (!this.basketCollides(this.camera.position.x, this.camera.position.z, nextYaw)) {
        this.yaw = nextYaw;
        this.applyCameraRotation();
      }
    }
    const forwardInput =
      Number(this.hasKeyAction("forward")) -
      Number(this.hasKeyAction("backward")) +
      this.stickInput.y;
    const sideInput =
      Number(this.hasKeyAction("right")) -
      Number(this.hasKeyAction("left")) +
      this.stickInput.x;
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    let desiredX = forwardInput * forwardX + sideInput * rightX;
    let desiredZ = forwardInput * forwardZ + sideInput * rightZ;
    const inputLength = Math.hypot(desiredX, desiredZ);
    const speed = this.hasKeyAction("sprint") ? FAST_WALK_SPEED : WALK_SPEED;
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
    this.applyWalkBob();
  }

  /** Kamera tetap stabil saat berjalan; ayunan langkah hanya diterapkan pada tangan & keranjang. */
  private applyWalkBob(): void {
    this.camera.position.y = EYE_HEIGHT;
    this.camera.rotation.z = 0;
  }

  private moveWithCollisions(
    deltaX: number,
    deltaZ: number,
    stopVelocity: boolean,
    ignoreBasket = false,
  ): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(deltaX), Math.abs(deltaZ)) / 0.12));
    const stepX = deltaX / steps;
    const stepZ = deltaZ / steps;
    const xLimit = BOUTIQUE_DIMENSIONS.width * 0.5 - 0.1 - PLAYER_RADIUS;
    const zLimit = BOUTIQUE_DIMENSIONS.depth * 0.5 - 0.1 - PLAYER_RADIUS;
    const blocked = (x: number, z: number): boolean =>
      ignoreBasket ? this.bodyBlocked(x, z) : this.collides(x, z);

    for (let index = 0; index < steps; index += 1) {
      const nextX = THREE.MathUtils.clamp(this.camera.position.x + stepX, -xLimit, xLimit);
      if (!blocked(nextX, this.camera.position.z)) {
        this.camera.position.x = nextX;
      } else if (stopVelocity) {
        this.walkVelocity.x = 0;
      }

      const nextZ = THREE.MathUtils.clamp(this.camera.position.z + stepZ, -zLimit, zLimit);
      if (!blocked(this.camera.position.x, nextZ)) {
        this.camera.position.z = nextZ;
      } else if (stopVelocity) {
        this.walkVelocity.z = 0;
      }
    }
    this.camera.position.y = EYE_HEIGHT;
  }

  private collides(x: number, z: number): boolean {
    return this.bodyBlocked(x, z) || this.basketCollides(x, z, this.yaw);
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
    this.walkToStand(CASHIER_VIEW.position, CASHIER_VIEW.target);
  }

  walkToFittingRoom(): void {
    this.walkToStand(FITTING_ROOM_VIEW.position, FITTING_ROOM_VIEW.target);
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
    if (this.disposed) throw new Error("Toko sudah ditutup.");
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
    if (product.category !== "sepatu") {
      // Busana gantung berayun pelan di rel; sepatu tetap diam di rak.
      instance.object.userData.sway = {
        phase: Math.random() * Math.PI * 2,
        baseZ: instance.object.rotation.z,
        baseY: instance.object.rotation.y,
        kick: 0,
      } satisfies GarmentSway;
    }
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
    this.walkToCategory(product.category, () => {
      if (!this.products.has(product.id)) return;
      this.selectedId = product.id;
      this.callbacks.onProductSelected(product);
    });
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

  /**
   * Berjalan otomatis ke depan produk di rak, menoleh ke produk tersebut, lalu
   * menjalankan animasi tangan mengambil pakaian satu per satu ke dalam keranjang.
   * Selama seluruh rangkaian berlangsung, input pengguna dikunci.
   */
  walkAndTakeProductToCart(
    productId: string,
    count = 1,
    hooks?: { onItemTaken?: () => void; onComplete?: () => void },
  ): boolean {
    const product = this.products.get(productId);
    if (!product) return false;
    const total = Math.max(1, Math.floor(count));
    const view =
      this.racks.getProductStandingView(productId) ??
      this.racks.getStandingView(product.data.category);
    this.autoSequenceActive = true;
    this.syncAutoAnimationState();
    this.walkToStand(view.position, view.target, () => {
      const fresh = this.products.get(productId);
      if (!fresh || this.disposed) {
        this.autoSequenceActive = false;
        this.syncAutoAnimationState();
        hooks?.onComplete?.();
        return;
      }
      let finished = 0;
      for (let unit = 0; unit < total; unit += 1) {
        this.basket.add(fresh.data, fresh.instance.object, this.reducedMotion, () => {
          finished += 1;
          hooks?.onItemTaken?.();
          if (finished >= total) {
            this.autoSequenceActive = false;
            this.syncAutoAnimationState();
            hooks?.onComplete?.();
          }
        });
      }
    });
    return true;
  }

  /** Joystick sentuh: x = kanan (+) / kiri (-), y = maju (+) / mundur (-). */
  setMoveInput(x: number, y: number): void {
    if (this.isAutoAnimating()) {
      this.stickInput.set(0, 0);
      return;
    }
    this.stickInput.set(x, y);
    if (this.stickInput.lengthSq() > 1) this.stickInput.normalize();
  }

  walkToMain(): void {
    this.walkToStand(ENTRANCE_STAND, MAIN_VIEW.target);
  }

  walkToCategory(category: GarmentCategoryId, onArrive?: () => void): void {
    const view = this.racks.getStandingView(category);
    this.walkToStand(view.position, view.target, onArrive);
  }

  /**
   * Berjalan kaki ke titik berdiri di depan sebuah objek (bukan terbang):
   * rute dicari dengan A* mengelilingi rak/meja/dinding, lalu diikuti dengan
   * kecepatan jalan normal, ritme langkah, dan collision seperti gerakan manual.
   * Sesampainya, pemain menoleh ke arah objek. onArrive dipanggil setelah tiba.
   */
  private walkToStand(stand: THREE.Vector3, lookAt: THREE.Vector3, onArrive?: () => void): void {
    this.clearMovementKeys();
    this.releaseActivePointer();
    this.exitLookLock();
    this.setHovered(null);
    this.walkVelocity.set(0, 0, 0);
    if (this.reducedMotion) {
      this.setView(stand, lookAt);
      onArrive?.();
      this.syncAutoAnimationState();
      return;
    }
    const from = new THREE.Vector2(this.camera.position.x, this.camera.position.z);
    const to = new THREE.Vector2(stand.x, stand.z);
    if (from.distanceTo(to) < 0.35) {
      this.autoWalk = { path: [], index: 0, goal: to, lookAt: lookAt.clone(), onArrive, turning: true, stuckFor: 0, replans: 0 };
      this.syncAutoAnimationState();
      return;
    }
    const raw = this.findPath(from, to);
    if (!raw) {
      // Tidak ada rute (seharusnya tidak terjadi): pindah langsung agar perintah tetap jalan.
      this.setView(stand, lookAt);
      onArrive?.();
      this.syncAutoAnimationState();
      return;
    }
    const smoothed = this.smoothPath(raw);
    this.autoWalk = {
      path: smoothed,
      index: smoothed.length > 1 ? 1 : 0,
      goal: to,
      lookAt: lookAt.clone(),
      onArrive,
      turning: false,
      stuckFor: 0,
      replans: 0,
    };
    this.syncAutoAnimationState();
  }

  private navPointBlocked(x: number, z: number): boolean {
    return this.obstacles.some(
      (box) =>
        x > box.min.x - NAV_MARGIN &&
        x < box.max.x + NAV_MARGIN &&
        z > box.min.z - NAV_MARGIN &&
        z < box.max.z + NAV_MARGIN,
    );
  }

  private navCellCenter(index: number): THREE.Vector2 {
    return new THREE.Vector2(
      NAV_MIN_X + ((index % NAV_COLS) + 0.5) * NAV_CELL,
      NAV_MIN_Z + (Math.floor(index / NAV_COLS) + 0.5) * NAV_CELL,
    );
  }

  private ensureNavGrid(): void {
    if (this.navBlocked) return;
    const blocked = new Uint8Array(NAV_COLS * NAV_ROWS);
    for (let row = 0; row < NAV_ROWS; row += 1) {
      for (let col = 0; col < NAV_COLS; col += 1) {
        const x = NAV_MIN_X + (col + 0.5) * NAV_CELL;
        const z = NAV_MIN_Z + (row + 0.5) * NAV_CELL;
        if (this.navPointBlocked(x, z)) blocked[row * NAV_COLS + col] = 1;
      }
    }
    this.navBlocked = blocked;
  }

  private nearestFreeCell(x: number, z: number): number {
    const blocked = this.navBlocked!;
    const col = THREE.MathUtils.clamp(Math.floor((x - NAV_MIN_X) / NAV_CELL), 0, NAV_COLS - 1);
    const row = THREE.MathUtils.clamp(Math.floor((z - NAV_MIN_Z) / NAV_CELL), 0, NAV_ROWS - 1);
    if (!blocked[row * NAV_COLS + col]) return row * NAV_COLS + col;
    const origin = new THREE.Vector2(x, z);
    let fallback = -1;
    let fallbackDistSq = Infinity;
    for (let radius = 1; radius <= 16; radius += 1) {
      let bestVisible = -1;
      let bestVisibleDistSq = Infinity;
      for (let dr = -radius; dr <= radius; dr += 1) {
        for (let dc = -radius; dc <= radius; dc += 1) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== radius) continue;
          const r = row + dr;
          const c = col + dc;
          if (r < 0 || r >= NAV_ROWS || c < 0 || c >= NAV_COLS) continue;
          const index = r * NAV_COLS + c;
          if (blocked[index]) continue;
          const center = this.navCellCenter(index);
          const distSq = origin.distanceToSquared(center);
          if (distSq < fallbackDistSq) {
            fallback = index;
            fallbackDistSq = distSq;
          }
          if (distSq < bestVisibleDistSq && this.bodyLineClear(origin, center)) {
            bestVisible = index;
            bestVisibleDistSq = distSq;
          }
        }
      }
      if (bestVisible >= 0) return bestVisible;
    }
    return fallback;
  }

  /** A* 8 arah pada grid navigasi; sudut tidak boleh dipotong menembus objek. */
  private findPath(from: THREE.Vector2, to: THREE.Vector2): THREE.Vector2[] | null {
    this.ensureNavGrid();
    const blocked = this.navBlocked!;
    const start = this.nearestFreeCell(from.x, from.y);
    const goal = this.nearestFreeCell(to.x, to.y);
    if (start < 0 || goal < 0) return null;
    if (start === goal) {
      return this.bodyLineClear(from, to)
        ? [from.clone(), to.clone()]
        : [from.clone(), this.navCellCenter(start), to.clone()];
    }

    const total = NAV_COLS * NAV_ROWS;
    const gScore = new Float64Array(total).fill(Infinity);
    const fScore = new Float64Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const goalCol = goal % NAV_COLS;
    const goalRow = Math.floor(goal / NAV_COLS);
    const heuristic = (index: number): number => {
      const dc = Math.abs((index % NAV_COLS) - goalCol);
      const dr = Math.abs(Math.floor(index / NAV_COLS) - goalRow);
      return Math.max(dc, dr) + (Math.SQRT2 - 1) * Math.min(dc, dr);
    };
    // Binary heap sederhana berisi indeks sel, diurutkan berdasarkan fScore.
    const heap: number[] = [];
    const push = (index: number): void => {
      heap.push(index);
      let i = heap.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (fScore[heap[parent]] <= fScore[heap[i]]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const pop = (): number => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const left = 2 * i + 1;
          const right = left + 1;
          let smallest = i;
          if (left < heap.length && fScore[heap[left]] < fScore[heap[smallest]]) smallest = left;
          if (right < heap.length && fScore[heap[right]] < fScore[heap[smallest]]) smallest = right;
          if (smallest === i) break;
          [heap[smallest], heap[i]] = [heap[i], heap[smallest]];
          i = smallest;
        }
      }
      return top;
    };

    gScore[start] = 0;
    fScore[start] = heuristic(start);
    push(start);
    const neighbors = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2],
    ] as const;
    while (heap.length > 0) {
      const current = pop();
      if (current === goal) {
        const path: THREE.Vector2[] = [];
        let node = goal;
        while (node !== -1) {
          path.push(this.navCellCenter(node));
          node = cameFrom[node];
        }
        path.reverse();
        // Jika posisi awal dekat rak (di dalam margin navigasi), simpan sel bebas pertama
        // sebagai langkah keluar ke lorong sebelum berbelok menuju tujuan.
        if (this.navPointBlocked(from.x, from.y) && from.distanceTo(path[0]) > 0.15) {
          path.unshift(from.clone());
        } else {
          path[0] = from.clone();
        }
        if (this.navPointBlocked(to.x, to.y) && to.distanceTo(path[path.length - 1]) > 0.15) {
          path.push(to.clone());
        } else {
          path[path.length - 1] = to.clone();
        }
        return path;
      }
      if (closed[current]) continue;
      closed[current] = 1;
      const col = current % NAV_COLS;
      const row = Math.floor(current / NAV_COLS);
      for (const [dc, dr, cost] of neighbors) {
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || c >= NAV_COLS || r < 0 || r >= NAV_ROWS) continue;
        const next = r * NAV_COLS + c;
        if (blocked[next] || closed[next]) continue;
        // Diagonal hanya boleh bila kedua sel tegak lurusnya bebas (tanpa memotong sudut).
        if (dc !== 0 && dr !== 0 && (blocked[row * NAV_COLS + c] || blocked[r * NAV_COLS + col])) continue;
        const tentative = gScore[current] + cost;
        if (tentative >= gScore[next]) continue;
        cameFrom[next] = current;
        gScore[next] = tentative;
        fScore[next] = tentative + heuristic(next);
        push(next);
      }
    }
    return null;
  }

  private bodyBlocked(x: number, z: number): boolean {
    return this.obstacles.some(
      (box) =>
        x > box.min.x - PLAYER_RADIUS &&
        x < box.max.x + PLAYER_RADIUS &&
        z > box.min.z - PLAYER_RADIUS &&
        z < box.max.z + PLAYER_RADIUS,
    );
  }

  private bodyLineClear(a: THREE.Vector2, b: THREE.Vector2): boolean {
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.1));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      if (this.bodyBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
    }
    return true;
  }

  private lineClear(a: THREE.Vector2, b: THREE.Vector2): boolean {
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.1));
    const yaw = Math.atan2(-(b.x - a.x), -(b.y - a.y));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.y + (b.y - a.y) * t;
      if (this.navPointBlocked(x, z) || this.basketCollides(x, z, yaw)) return false;
    }
    return true;
  }

  /** Buang waypoint yang tidak perlu: tarik garis lurus sejauh pandangan bebas. */
  private smoothPath(points: THREE.Vector2[]): THREE.Vector2[] {
    if (points.length <= 2) return points;
    const result: THREE.Vector2[] = [points[0]];
    let anchor = 0;
    while (anchor < points.length - 1) {
      let farthest = anchor + 1;
      for (let i = points.length - 1; i > anchor + 1; i -= 1) {
        if (this.lineClear(points[anchor], points[i])) {
          farthest = i;
          break;
        }
      }
      result.push(points[farthest]);
      anchor = farthest;
    }
    return result;
  }

  /** Titik bidik halus ±0,95 m ke depan di sepanjang rute agar kamera auto-walk tidak goyang di tikungan. */
  private autoWalkLookPoint(walk: AutoWalk, fromX: number, fromZ: number): THREE.Vector2 {
    let remaining = 0.95;
    let prevX = fromX;
    let prevZ = fromZ;
    for (let i = walk.index; i < walk.path.length; i += 1) {
      const point = walk.path[i];
      const segDx = point.x - prevX;
      const segDz = point.y - prevZ;
      const segLen = Math.hypot(segDx, segDz);
      if (segLen >= remaining && segLen > 0.001) {
        const t = remaining / segLen;
        return new THREE.Vector2(prevX + segDx * t, prevZ + segDz * t);
      }
      remaining -= segLen;
      prevX = point.x;
      prevZ = point.y;
    }
    return new THREE.Vector2(walk.lookAt.x, walk.lookAt.z);
  }

  private updateAutoWalk(delta: number): void {
    const walk = this.autoWalk;
    if (!walk) return;
    if (walk.turning) {
      this.walkMotion = THREE.MathUtils.damp(this.walkMotion, 0, 8, delta);
      const angles = getViewAngles(this.camera.position, walk.lookAt);
      const yawDelta = Math.atan2(Math.sin(angles.yaw - this.yaw), Math.cos(angles.yaw - this.yaw));
      const pitchDelta = angles.pitch - this.pitch;
      const blend = 1 - Math.exp(-5.5 * delta);
      this.yaw += yawDelta * blend;
      this.pitch += pitchDelta * blend;
      this.applyCameraRotation();
      if (Math.abs(yawDelta) < 0.02 && Math.abs(pitchDelta) < 0.02) {
        this.yaw = angles.yaw;
        this.pitch = angles.pitch;
        this.applyCameraRotation();
        this.autoWalk = null;
        walk.onArrive?.();
        this.syncAutoAnimationState();
      }
      return;
    }
    while (walk.index < walk.path.length) {
      const waypoint = walk.path[walk.index];
      const dist = Math.hypot(waypoint.x - this.camera.position.x, waypoint.y - this.camera.position.z);
      const arriveDist = walk.index < walk.path.length - 1 ? 0.24 : 0.12;
      if (dist > arriveDist) break;
      walk.index += 1;
    }
    if (walk.index >= walk.path.length) {
      walk.turning = true;
      return;
    }
    const target = walk.path[walk.index];
    const dx = target.x - this.camera.position.x;
    const dz = target.y - this.camera.position.z;
    const distance = Math.hypot(dx, dz);
    // Hadapkan kamera dengan halus ke titik depan rute (tanpa bobbing/goyang kamera);
    // ayunan langkah hanya diterapkan pada gerakan tangan & keranjang.
    const lookPoint = this.autoWalkLookPoint(walk, this.camera.position.x, this.camera.position.z);
    const lookDx = lookPoint.x - this.camera.position.x;
    const lookDz = lookPoint.y - this.camera.position.z;
    if (Math.hypot(lookDx, lookDz) > 0.15) {
      const desiredYaw = Math.atan2(-lookDx, -lookDz);
      const yawDelta = Math.atan2(Math.sin(desiredYaw - this.yaw), Math.cos(desiredYaw - this.yaw));
      const yawAlpha = 1 - Math.exp(-5.0 * delta);
      const maxTurn = 2.4 * delta;
      this.yaw += THREE.MathUtils.clamp(yawDelta * yawAlpha, -maxTurn, maxTurn);
    }
    this.pitch = THREE.MathUtils.damp(this.pitch, 0, 4, delta);
    this.applyCameraRotation();
    const step = Math.min(WALK_SPEED * delta, distance);
    const previousX = this.camera.position.x;
    const previousZ = this.camera.position.z;
    this.moveWithCollisions((dx / distance) * step, (dz / distance) * step, false, true);
    const moved = Math.hypot(this.camera.position.x - previousX, this.camera.position.z - previousZ);
    const actualSpeed = delta > 0 ? moved / delta : 0;
    const targetMotion = this.reducedMotion ? 0 : THREE.MathUtils.clamp(actualSpeed / WALK_SPEED, 0, 1);
    this.walkPhase = (this.walkPhase + moved * ((Math.PI * 2) / WALK_CYCLE_DISTANCE)) % (Math.PI * 2);
    this.walkMotion = THREE.MathUtils.damp(this.walkMotion, targetMotion, 12, delta);
    if (moved < step * 0.3) {
      walk.stuckFor += delta;
      if (walk.stuckFor > 0.8) {
        walk.stuckFor = 0;
        walk.replans += 1;
        const from = new THREE.Vector2(this.camera.position.x, this.camera.position.z);
        const raw = walk.replans > 2 ? null : this.findPath(from, walk.goal);
        if (!raw) {
          // Bila terjebak setelah 2x replan, pindah langsung ke titik tujuan agar onArrive & kunci input tetap selesai bersih.
          this.setView(new THREE.Vector3(walk.goal.x, EYE_HEIGHT, walk.goal.y), walk.lookAt);
          this.autoWalk = null;
          walk.onArrive?.();
          this.syncAutoAnimationState();
          return;
        }
        const smoothed = this.smoothPath(raw);
        walk.path = smoothed;
        walk.index = smoothed.length > 1 ? 1 : 0;
      }
    } else {
      walk.stuckFor = 0;
    }
  }

  /**
   * Ayunan busana di rel: sangat pelan saat diam, lebih kuat sebentar ketika
   * pembeli berjalan melewatinya, lalu kembali tenang.
   */
  private updateGarmentSway(now: number, delta: number): void {
    const seconds = now / 1000;
    const moving = this.walkMotion > 0.15;
    for (const product of this.products.values()) {
      const object = product.instance.object;
      const sway = object.userData.sway as GarmentSway | undefined;
      if (!sway) continue;
      if (this.reducedMotion) {
        object.rotation.z = sway.baseZ;
        object.rotation.y = sway.baseY;
        continue;
      }
      if (moving) {
        object.getWorldPosition(swayProbe);
        const dx = swayProbe.x - this.camera.position.x;
        const dz = swayProbe.z - this.camera.position.z;
        if (dx * dx + dz * dz < SWAY_BRUSH_RADIUS * SWAY_BRUSH_RADIUS) sway.kick = 1;
      }
      sway.kick = Math.max(0, sway.kick - delta * 0.6);
      const amplitude = 0.014 + 0.06 * sway.kick * sway.kick;
      object.rotation.z = sway.baseZ + Math.sin(seconds * 1.7 + sway.phase) * amplitude;
      object.rotation.y = sway.baseY + Math.sin(seconds * 0.9 + sway.phase * 1.3) * amplitude * 0.6;
    }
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
    this.updateAutoWalk(delta);
    this.updateMovement(delta);
    this.updateSelectedRange();
    this.updateFittingRoomProximity();
    this.updateCashierProximity();
    this.updatePopAnimations(now);
    this.updateGarmentSway(now, delta);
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
    this.autoWalk = null;
    this.autoSequenceActive = false;
    this.autoAnimatingReported = false;
    this.warmupResolve?.();
    cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.resizeObserver.disconnect();
    this.themeObserver.disconnect();
    this.motionQuery.removeEventListener("change", this.onMotionPreference);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    document.removeEventListener("focusin", this.onFocusIn);
    window.removeEventListener("blur", this.clearInput);
    window.removeEventListener("pagehide", this.clearInput);
    window.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.removeEventListener("pointercancel", this.onPointerCancel);
    this.renderer.domElement.removeEventListener("lostpointercapture", this.onLostPointerCapture);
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
