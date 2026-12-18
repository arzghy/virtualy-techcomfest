"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Armchair,
  ArrowLeft,
  DoorOpen,
  HelpCircle,
  Keyboard,
  LogIn,
  MapPin,
  Minus,
  MonitorSmartphone,
  Navigation,
  Palette,
  Plus,
  RefreshCw,
  ScanLine,
  ShoppingBasket,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { resetStoreTheme, saveStoreTheme, setPendingMapFocus, storeSlug } from "@/dashboard/stores";
import {
  loadLocalStoreTheme,
  resolveStoreTheme,
  saveLocalStoreTheme,
  type StoreTheme,
} from "@/store3d/store-theme";
import { BoutiqueEngine, MAIN_VIEW } from "@/store3d/BoutiqueEngine";
import { FITTING_ROOM_EXIT_VIEW } from "@/store3d/BoutiqueRoom";
import { MAX_PRODUCTS_PER_CATEGORY } from "@/store3d/DisplayRacks";
import {
  CATEGORY_BY_ID,
  finalPrice,
  formatRupiah,
  parseSizes,
  type AssetLoadReport,
  type BoutiqueProduct,
  type GarmentCategoryId,
} from "@/store3d/catalog";
import {
  clearStoredSimulation,
  consumeFittingRoomReturn,
  isStoreCleared,
  loadStoredCart,
  saveStoredCart,
  setStoreCleared,
} from "@/store3d/storage";
import {
  createRemoteProduct,
  deleteProduct,
  isRemoteStore,
  loadProducts,
  saveLocalProduct,
} from "@/store3d/product-repository";
import { isPaymentEnabled } from "@/payment/orders";
import { CashierCheckout, type CheckoutLine } from "./CashierCheckout";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import {
  BOUTIQUE_DEMO_TOUR_KEY,
  BOUTIQUE_TOUR_KEY,
  buildBoutiqueTourSteps,
} from "@/components/tour/boutique-tour-steps";
import { consumeQueuedVirtyAction, queueVirtyAction, runVirtyAction, useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import { ProductStudio } from "./ProductStudio";
import { StoreDesigner } from "./StoreDesigner";
import { StoreSwitcher } from "./StoreSwitcher";
import { GarmentPreview } from "./GarmentPreview";
import { useTheme } from "@/components/theme-provider";
import { TouchJoystick } from "./TouchJoystick";
import { useExternalInput } from "@/hooks/use-external-input";

const MAX_UNITS_PER_LINE = 20;

function cartLineKey(product: BoutiqueProduct): string {
  return `${product.id}|${product.selectedSize ?? ""}`;
}

function groupCart(items: readonly BoutiqueProduct[]): CheckoutLine[] {
  const lines = new Map<string, CheckoutLine>();
  for (const item of items) {
    const key = cartLineKey(item);
    const current = lines.get(key);
    if (current) current.quantity += 1;
    else lines.set(key, { key, product: item, size: item.selectedSize, quantity: 1 });
  }
  return Array.from(lines.values());
}

function mergeReports(reports: readonly AssetLoadReport[]): AssetLoadReport {
  const seen = new Set<string>();
  const failed = reports.flatMap((report) => report.failed).filter((failure) => {
    const key = `${failure.category}:${failure.file}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    loaded: reports.reduce((total, report) => total + report.loaded, 0),
    failed,
  };
}

export interface BoutiqueStoreContext {
  id: string;
  name: string;
  ratingLabel: string;
  isOwner: boolean;
  /** Desain 3D tersimpan milik lapak (dari API). */
  theme?: StoreTheme | null;
}

type BoutiqueExperienceProps = {
  embedded?: boolean;
  onExit?: () => void;
  onReady?: () => void;
  /** Toko dari peta dashboard. Tanpa toko, halaman berjalan sebagai simulasi contoh. */
  store?: BoutiqueStoreContext;
  openStudioOnReady?: boolean;
  enforceLandscape?: boolean;
  landscapeGuardVariant?: "standalone" | "inline" | "fullscreen";
  onPortraitBlockedChange?: (blocked: boolean) => void;
  /** Buka panel Desain Toko 3D begitu butik siap (dari tombol "Desain 3D" di peta). */
  openDesignerOnReady?: boolean;
  /** Aktifkan kemunculan otomatis panduan butik (di landing aktif setelah awan terbuka). */
  tourReady?: boolean;
};

export function BoutiqueExperience({
  embedded = false,
  onExit,
  onReady,
  store,
  openStudioOnReady = false,
  enforceLandscape = !embedded,
  landscapeGuardVariant = embedded ? "fullscreen" : "standalone",
  onPortraitBlockedChange,
  openDesignerOnReady = false,
  tourReady,
}: BoutiqueExperienceProps = {}) {
  const router = useRouter();
  const pathname = usePathname();
  /** null = belum diketahui; false = tamu (belum masuk). */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    const supabase = createClient();
    let cancelled = false;
    void supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setSignedIn(Boolean(data.session));
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session)));
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);
  const { resolvedTheme, reducedMotion } = useTheme();
  const { hasExternalInput, mode: inputMode, setMode: setInputMode } = useExternalInput();
  const storeId = store?.id;
  const currentSlug = store ? storeSlug(store.name) : "butik-danau";
  const canEdit = !store || store.isOwner;
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BoutiqueEngine | null>(null);
  const initialSpawnRef = useRef<{ slug: string; fromFittingRoom: boolean } | null>(null);
  const overlayOpenRef = useRef(false);
  const cartReturnsToLook = useRef(false);
  const cardReturnsToLook = useRef(false);
  const lookLockedRef = useRef(false);
  const cartOpenRef = useRef(false);
  const studioOpenRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const [report, setReport] = useState<AssetLoadReport | null>(null);
  const [productCount, setProductCount] = useState(0);
  const [loadingSamples, setLoadingSamples] = useState(true);
  const [studioOpen, setStudioOpen] = useState(false);
  const [selected, setSelected] = useState<BoutiqueProduct | null>(null);
  const [cartItems, setCartItems] = useState<BoutiqueProduct[]>([]);
  const cartItemsRef = useRef<BoutiqueProduct[]>(cartItems);
  cartItemsRef.current = cartItems;
  const [cartOpen, setCartOpen] = useState(false);
  const [autoAnimating, setAutoAnimating] = useState(false);
  const [autoAnimLabel, setAutoAnimLabel] = useState("Berjalan otomatis…");
  const [fittingRoomNearby, setFittingRoomNearby] = useState(false);
  const [cashierNearby, setCashierNearby] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pickSize, setPickSize] = useState<string | null>(null);
  const [portraitBlocked, setPortraitBlocked] = useState(false);
  const storeName = store?.name ?? "Butik Danau";
  const remoteTheme = store?.theme ?? null;
  const [savedTheme, setSavedTheme] = useState<StoreTheme>(() => resolveStoreTheme(storeId, remoteTheme));
  const [designerOpen, setDesignerOpen] = useState(false);
  const [pickQuantity, setPickQuantity] = useState(1);
  const openCheckoutRef = useRef<() => void>(() => undefined);
  const [lookLocked, setLookLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isPortraitBlocked = enforceLandscape && portraitBlocked;

  useEffect(() => {
    onPortraitBlockedChange?.(isPortraitBlocked);
  }, [isPortraitBlocked, onPortraitBlockedChange]);

  const allowTour = (tourReady ?? !embedded) && !isPortraitBlocked;
  const tourSteps = useMemo(
    () => buildBoutiqueTourSteps({ embedded, canEdit, isStore: Boolean(store) }),
    [embedded, canEdit, store],
  );
  const tour = useSpotlightTour({
    storageKey: embedded ? BOUTIQUE_DEMO_TOUR_KEY : BOUTIQUE_TOUR_KEY,
    steps: tourSteps,
    autoStart: allowTour,
    activeAllowed: allowTour,
    blocked:
      loadingSamples ||
      isPortraitBlocked ||
      autoAnimating ||
      studioOpen ||
      designerOpen ||
      cartOpen ||
      checkoutOpen ||
      selected !== null,
    syncDeps: [canEdit, embedded],
  });

  useEffect(() => {
    if (tour.open && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }, [tour.open]);

  useEffect(() => {
    setCartItems(loadStoredCart(storeId));
  }, [storeId]);

  // Toko 3D hanya bisa dipakai dalam posisi mendatar. Deteksinya memakai ukuran
  // elemen toko, bukan media query `orientation`/`pointer`: emulator ponsel di
  // Chrome (extension) tidak mengubah `pointer`/`any-pointer` menjadi `coarse`,
  // dan bila halaman berjalan di dalam iframe emulator, media query orientasi
  // bisa mengikuti jendela luar (desktop) sehingga overlay tidak pernah muncul.
  // Kunci orientasi OS juga tidak dipakai: `screen.orientation.lock` hanya jalan
  // saat fullscreen (wajib gestur) dan manifest PWA berlaku untuk seluruh
  // aplikasi. Overlay ini hanya ada di komponen toko 3D, jadi halaman lain,
  // ruang coba, preview tertanam, dan laptop tidak terpengaruh.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const evaluate = () => {
      const { width, height } = viewport.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      const isPortrait = height > width;
      // Hanya pointer utama: laptop layar sentuh tetap ber-pointer `fine`
      // sehingga jendela tinggi di desktop tidak ikut terkunci.
      const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
      // Emulator ponsel di desktop pointer-nya tetap `fine`, jadi lebar kotak
      // toko dipakai sebagai sinyal ketiga: kotak sempit = perilaku ponsel.
      const phoneSized = width <= 560;
      setPortraitBlocked(isPortrait && (coarsePointer || phoneSized));
    };

    evaluate();
    const observer = new ResizeObserver(evaluate);
    observer.observe(viewport);
    window.addEventListener("orientationchange", evaluate);
    window.addEventListener("resize", evaluate);
    return () => {
      observer.disconnect();
      window.removeEventListener("orientationchange", evaluate);
      window.removeEventListener("resize", evaluate);
    };
  }, []);

  useEffect(() => {
    lookLockedRef.current = lookLocked;
    cartOpenRef.current = cartOpen;
    studioOpenRef.current = studioOpen;
  }, [lookLocked, cartOpen, studioOpen]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isOverlayOpen =
    selected !== null ||
    cartOpen ||
    studioOpen ||
    checkoutOpen ||
    designerOpen ||
    tour.open ||
    isPortraitBlocked;
  overlayOpenRef.current = isOverlayOpen;

  useEffect(() => {
    engineRef.current?.setOverlayOpen(isOverlayOpen);
  }, [isOverlayOpen]);

  useEffect(() => {
    engineRef.current?.setCartCount(cartItems.length);
  }, [cartItems.length, loadingSamples]);

  // Keranjang tersimpan di sesi: tampilkan isinya di keranjang tangan setelah butik siap.
  const cartRestored = useRef(false);
  useEffect(() => {
    if (loadingSamples || cartRestored.current || !engineRef.current) return;
    cartRestored.current = true;
    engineRef.current.syncCart(cartItems);
  }, [loadingSamples, cartItems]);

  useEffect(() => {
    const sizes = selected ? parseSizes(selected.sizes) : [];
    setPickSize(sizes.length === 1 ? sizes[0] : null);
    setPickQuantity(1);
  }, [selected]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let active = true;
    let engine: BoutiqueEngine | null = null;
    const initialize = async () => {
      try {
        if (initialSpawnRef.current?.slug !== currentSlug) {
          initialSpawnRef.current = {
            slug: currentSlug,
            fromFittingRoom: consumeFittingRoomReturn(currentSlug),
          };
        }
        const initialView = initialSpawnRef.current.fromFittingRoom
          ? FITTING_ROOM_EXIT_VIEW
          : MAIN_VIEW;
        engine = new BoutiqueEngine(
          viewport,
          {
            onProductSelected: (product) => {
              if (!active) return;
              if (product) {
                if (lookLockedRef.current) cardReturnsToLook.current = true;
                setSelected(product);
                return;
              }
              setSelected(null);
              if (!cardReturnsToLook.current) return;
              cardReturnsToLook.current = false;
              if (cartOpenRef.current || studioOpenRef.current) return;
              engineRef.current?.enterLookMode();
            },
            onFittingRoomNearby: (nearby) => {
              if (active) setFittingRoomNearby(nearby);
            },
            onCashierNearby: (nearby) => {
              if (active) setCashierNearby(nearby);
            },
            onCashierRequested: () => {
              if (active) openCheckoutRef.current();
            },
            onLookModeChange: (locked) => {
              if (active) setLookLocked(locked);
            },
            onAutoAnimationChange: (running) => {
              if (!active) return;
              setAutoAnimating(running);
              if (!running) setAutoAnimLabel("Berjalan otomatis…");
            },
            onError: (message) => {
              if (active) setError(message);
            },
          },
          { embedded, initialView },
        );
        engineRef.current = engine;
        engine.setOverlayOpen(overlayOpenRef.current);
        setLoadingSamples(true);

        let stored: BoutiqueProduct[] = [];
        try {
          stored = await loadProducts(storeId);
        } catch (reason: unknown) {
          if (active) {
            setError(
              `Produk toko belum dapat dimuat dari server. ${reason instanceof Error ? reason.message : String(reason)}`,
            );
          }
        }
        if (!active) return;
        const cleared = storeId ? true : isStoreCleared() && stored.length === 0;
        const reports: AssetLoadReport[] = [];
        if (!cleared) {
          reports.push(await engine.loadSampleCollection());
        }
        if (stored.length > 0) {
          reports.push(await engine.restoreUploadedProducts(stored));
        }

        if (!active) return;
        // Warm the GPU behind the teleport veil so the reveal is already smooth.
        await engine.warmup();
        if (!active) return;
        const merged = reports.length ? mergeReports(reports) : { loaded: 0, failed: [] };
        setReport(merged);
        setProductCount(engine.getProductCount());
        setLoadingSamples(false);
        onReadyRef.current?.();
      } catch (reason: unknown) {
        if (!active) return;
        setLoadingSamples(false);
        onReadyRef.current?.();
        setError(
          `Butik 3D tidak dapat dimulai. Pastikan browser mengaktifkan WebGL dan perangkat keras grafis. ${
            reason instanceof Error ? reason.message : String(reason)
          }`,
        );
      }
    };

    void initialize();

    return () => {
      active = false;
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [storeId, currentSlug, embedded]);

  useEffect(() => {
    if (openStudioOnReady && canEdit && !loadingSamples) setStudioOpen(true);
  }, [openStudioOnReady, canEdit, loadingSamples]);

  useEffect(() => {
    if (openDesignerOnReady && canEdit && !loadingSamples) setDesignerOpen(true);
  }, [openDesignerOnReady, canEdit, loadingSamples]);

  // Toko tanpa Go API (simulasi & toko lokal) menyimpan desainnya di browser.
  useEffect(() => {
    if (isRemoteStore(storeId)) {
      setSavedTheme(resolveStoreTheme(storeId, remoteTheme));
      return;
    }
    setSavedTheme(resolveStoreTheme(storeId, loadLocalStoreTheme(storeId) ?? remoteTheme));
  }, [storeId, remoteTheme]);

  // Engine dibuat di efek sebelumnya, jadi ref sudah terisi saat efek ini berjalan.
  useEffect(() => {
    engineRef.current?.applyStoreTheme(savedTheme, storeName);
  }, [savedTheme, storeName]);

  const previewTheme = useCallback(
    (theme: StoreTheme) => engineRef.current?.applyStoreTheme(theme, storeName),
    [storeName],
  );

  const closeDesigner = useCallback(() => {
    setDesignerOpen(false);
    engineRef.current?.applyStoreTheme(savedTheme, storeName);
  }, [savedTheme, storeName]);

  const saveDesign = useCallback(
    async (theme: StoreTheme) => {
      if (isRemoteStore(storeId)) {
        const record = await saveStoreTheme(storeId, theme);
        setSavedTheme(record.theme ?? theme);
      } else {
        const result = saveLocalStoreTheme(storeId, theme);
        if (!result.ok) throw new Error(result.message);
        setSavedTheme(theme);
      }
      setDesignerOpen(false);
      setNotice("Desain toko 3D disimpan.");
    },
    [storeId],
  );

  const resetDesign = useCallback(async () => {
    if (isRemoteStore(storeId)) await resetStoreTheme(storeId);
    else saveLocalStoreTheme(storeId, null);
    setSavedTheme(resolveStoreTheme(storeId, null));
    setDesignerOpen(false);
    setNotice("Desain toko kembali ke bawaan.");
  }, [storeId]);

  const reloadSamples = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setError(null);
    setNotice(null);
    setLoadingSamples(true);
    try {
      setStoreCleared(false);
      const nextReport = await engine.loadSampleCollection();
      setReport(nextReport);
      setProductCount(engine.getProductCount());
      setNotice(nextReport.loaded === 10 ? "Sepuluh kategori contoh telah dipajang." : null);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoadingSamples(false);
    }
  }, []);

  const clearStore = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || loadingSamples) return;
    setError(null);
    engine.clearProducts();
    clearStoredSimulation();
    setSelected(null);
    setReport({ loaded: 0, failed: [] });
    setProductCount(0);
    engine.walkToMain();
    setNotice("Semua produk telah dikosongkan dari rak.");
  }, [loadingSamples]);

  const displayProduct = useCallback(async (product: Omit<BoutiqueProduct, "id" | "isSample">) => {
    const engine = engineRef.current;
    if (!engine) throw new Error("Mesin butik belum siap. Muat ulang halaman lalu coba lagi.");
    let displayed: BoutiqueProduct;
    let saved: { ok: true } | { ok: false; message: string };
    if (isRemoteStore(storeId)) {
      // Simpan ke server dulu supaya id produk di rak sama dengan id di database.
      displayed = await createRemoteProduct(storeId, product);
      await engine.restoreUploadedProducts([displayed]);
      engine.walkToCategory(displayed.category);
      saved = { ok: true };
    } else {
      displayed = await engine.addUploadedProduct(product);
      saved = saveLocalProduct(displayed, storeId);
    }
    setStoreCleared(false);
    const total = engine.getProductCount();
    const categoryLabel = CATEGORY_BY_ID[displayed.category].label;
    setProductCount(total);
    setReport((current) => ({ loaded: total, failed: current?.failed ?? [] }));
    setNotice(
      saved.ok
        ? `${displayed.name} telah dipajang di rak ${categoryLabel} dan tersimpan.`
        : `${displayed.name} telah dipajang di rak ${categoryLabel}. ${saved.message}`,
    );
  }, [storeId]);

  const goToCategory = useCallback((category: GarmentCategoryId) => {
    setSelected(null);
    setAutoAnimLabel(`Berjalan menuju rak ${CATEGORY_BY_ID[category]?.label ?? ""}…`);
    engineRef.current?.walkToCategory(category);
  }, []);

  const closeStudio = useCallback(() => setStudioOpen(false), []);

  const closeProductCard = useCallback(() => {
    setSelected(null);
    if (!cardReturnsToLook.current) return;
    cardReturnsToLook.current = false;
    if (cartOpenRef.current || studioOpenRef.current) return;
    engineRef.current?.enterLookMode();
  }, []);

  const closeCart = useCallback(() => {
    setCartOpen(false);
    if (!cartReturnsToLook.current) return;
    cartReturnsToLook.current = false;
    engineRef.current?.enterLookMode();
  }, []);

  useEffect(() => {
    if ((!lookLocked && !cartOpen) || autoAnimating) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "f" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName))) return;
      if (cartOpen) {
        closeCart();
        return;
      }
      cartReturnsToLook.current = true;
      setCartOpen(true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lookLocked, cartOpen, closeCart, autoAnimating]);

  const selectedSizes = selected ? parseSizes(selected.sizes) : [];
  const selectedInCart = selected ? cartItems.filter((item) => item.id === selected.id).length : 0;
  const selectedAvailable = selected ? Math.max(0, selected.stock - selectedInCart) : 0;
  const maxPick = Math.min(selectedAvailable, MAX_UNITS_PER_LINE);

  const persistCart = useCallback(
    (nextCart: BoutiqueProduct[]) => {
      setCartItems(nextCart);
      const saved = saveStoredCart(nextCart, storeId);
      setError(saved.ok ? null : saved.message);
    },
    [storeId],
  );

  const addToCart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selected) return;
    if (selectedAvailable <= 0) {
      setError(
        selected.stock <= 0
          ? `${selected.name} sedang habis.`
          : `Semua stok ${selected.name} (${selected.stock}) sudah ada di keranjang.`,
      );
      return;
    }
    if (selectedSizes.length > 1 && !pickSize) {
      setError("Pilih ukuran dulu sebelum memasukkan ke keranjang.");
      return;
    }
    const quantity = Math.max(1, Math.min(pickQuantity, maxPick));
    try {
      for (let unit = 0; unit < quantity; unit += 1) engine.addProductToCart(selected.id);
      const item: BoutiqueProduct = { ...selected, selectedSize: pickSize ?? undefined };
      persistCart([...cartItems, ...Array.from({ length: quantity }, () => item)]);
      setNotice(
        `${quantity > 1 ? `${quantity}× ` : ""}${selected.name}${pickSize ? ` (${pickSize})` : ""} masuk keranjang.`,
      );
      closeProductCard();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [cartItems, selected, selectedAvailable, selectedSizes.length, pickSize, pickQuantity, maxPick, persistCart, closeProductCard]);

  const changeLineQuantity = useCallback(
    (key: string, delta: number) => {
      const lineItems = cartItems.filter((item) => cartLineKey(item) === key);
      const sample = lineItems[0];
      if (!sample) return;
      let nextCart: BoutiqueProduct[];
      if (delta > 0) {
        const unitsOfProduct = cartItems.filter((item) => item.id === sample.id).length;
        if (unitsOfProduct >= sample.stock) {
          setNotice(`Stok ${sample.name} hanya ${sample.stock}.`);
          return;
        }
        if (lineItems.length >= MAX_UNITS_PER_LINE) {
          setNotice(`Maksimal ${MAX_UNITS_PER_LINE} pcs per produk.`);
          return;
        }
        nextCart = [...cartItems, sample];
      } else {
        const index = cartItems.map(cartLineKey).lastIndexOf(key);
        nextCart = cartItems.filter((_, itemIndex) => itemIndex !== index);
      }
      persistCart(nextCart);
      engineRef.current?.syncCart(nextCart);
    },
    [cartItems, persistCart],
  );

  const removeLine = useCallback(
    (key: string) => {
      const nextCart = cartItems.filter((item) => cartLineKey(item) !== key);
      if (nextCart.length === cartItems.length) return;
      persistCart(nextCart);
      engineRef.current?.syncCart(nextCart);
      setNotice("Produk dihapus dari keranjang.");
    },
    [cartItems, persistCart],
  );

  const enterFittingRoom = useCallback(() => {
    const saved = saveStoredCart(cartItems, storeId);
    if (!saved.ok) {
      setError(saved.message);
      return;
    }
    const query = store ? `?toko=${encodeURIComponent(store.id)}` : "";
    router.push(`/simulation/${currentSlug}/tryon/photo${query}`);
  }, [cartItems, currentSlug, router, store, storeId]);

  const cartLines = groupCart(cartItems);
  const cartTotal = cartLines.reduce((sum, line) => sum + finalPrice(line.product) * line.quantity, 0);
  const payBlockedReason = !store
    ? "Simulasi contoh tidak dapat dibayar. Kunjungi toko dari peta untuk berbelanja."
    : store.isOwner
      ? "Ini toko Anda sendiri, jadi tidak dapat dibeli."
      : !isPaymentEnabled() || !isRemoteStore(storeId)
        ? "Pembayaran online belum diaktifkan di server ini."
        : null;
  // Tamu boleh menjelajah dan mengisi keranjang, tetapi membayar butuh akun agar
  // voucher QR terikat ke pembeli. Keranjang tersimpan di sessionStorage sehingga
  // tetap utuh setelah kembali dari halaman masuk.
  const loginToPayHref =
    store && !payBlockedReason && signedIn === false ? `/login?next=${encodeURIComponent(pathname)}` : null;

  const goToCashier = useCallback(() => {
    setCartOpen(false);
    cartReturnsToLook.current = false;
    setSelected(null);
    setAutoAnimLabel("Berjalan menuju meja kasir…");
    engineRef.current?.walkToCashier();
  }, []);

  const openCheckout = useCallback(() => {
    if (cartItems.length === 0) {
      setNotice("Keranjang masih kosong. Ambil produk dari rak dulu.");
      return;
    }
    setCartOpen(false);
    cartReturnsToLook.current = false;
    setSelected(null);
    engineRef.current?.exitLookMode();
    engineRef.current?.placeBasketAtCashier();
    setCheckoutOpen(true);
  }, [cartItems.length]);
  openCheckoutRef.current = openCheckout;

  const closeCheckout = useCallback(() => {
    setCheckoutOpen(false);
    engineRef.current?.takeBasketBack();
    viewportRef.current?.focus({ preventScroll: true });
  }, []);

  const refreshRack = useCallback(
    async (focusCategory?: GarmentCategoryId) => {
      const engine = engineRef.current;
      if (!engine || !isRemoteStore(storeId)) return;
      try {
        const fresh = await loadProducts(storeId);
        if (engineRef.current !== engine) return;
        engine.clearProducts();
        await engine.restoreUploadedProducts(fresh);
        if (engineRef.current !== engine) return;
        setProductCount(engine.getProductCount());
        setSelected(null);
        if (focusCategory) engine.walkToCategory(focusCategory);
      } catch (reason: unknown) {
        setError(`Rak belum bisa diperbarui. ${reason instanceof Error ? reason.message : String(reason)}`);
      }
    },
    [storeId],
  );

  const handleOrderPlaced = useCallback(() => {
    // Barang sudah tercatat di pesanan: keranjang dikosongkan, belanjaan dibungkus.
    persistCart([]);
    engineRef.current?.celebratePurchase();
  }, [persistCart]);

  const handlePaid = useCallback(() => {
    // Stok berkurang setelah lunas; produk yang habis hilang dari rak.
    void refreshRack();
  }, [refreshRack]);

  const moveWithStick = useCallback((x: number, y: number) => {
    engineRef.current?.setMoveInput(x, y);
  }, []);

  const virtyContext = useCallback(
    (): VirtyContext => ({
      active_view: "store",
      active_store_id: isRemoteStore(storeId) ? storeId : undefined,
      selected_product_id: selected?.id,
      // Isi keranjang per baris (produk + ukuran) agar Virty bisa mengubahnya.
      cart: groupCart(cartItems).map((line) => ({
        product_id: line.product.id,
        name: line.product.name,
        size: line.size ?? "",
        quantity: line.quantity,
      })),
    }),
    [storeId, selected, cartItems],
  );



  // Virty mengendalikan toko ini: rak 3D, keranjang, ruang coba, dan navigasi (termasuk pindah langsung ke toko lain).
  useVirtyActions((action) => {
    const engine = engineRef.current;
    if (!engine) return false;
    if (action.type === "UPLOAD_TRYON_PHOTO") {
      engine.exitLookMode();
      const saved = saveStoredCart(cartItems, storeId);
      if (!saved.ok) {
        setError(saved.message);
        return true;
      }
      const params = new URLSearchParams({ upload: "1" });
      if (store) params.set("toko", store.id);
      router.push(`/simulation/${currentSlug}/tryon/photo?${params.toString()}`);
      return true;
    }
    // Pindah langsung dari Toko A ke Toko B (tanpa perlu kembali ke peta dulu).
    if (action.storeId && storeId && action.storeId !== storeId) {
      if (action.type === "VISIT_STORE" && action.storeName) {
        engine.exitLookMode();
        setSelected(null);
        setCartOpen(false);
        setStudioOpen(false);
        setDesignerOpen(false);
        setCheckoutOpen(false);
        router.push(`/simulation/${storeSlug(action.storeName)}`);
        return true;
      }
      if ((action.type === "FOCUS_PRODUCT" || action.type === "ADD_TO_CART") && action.storeName) {
        engine.exitLookMode();
        queueVirtyAction(action);
        router.push(`/simulation/${storeSlug(action.storeName)}`);
        return true;
      }
      if (action.type === "TRY_ON" && action.storeName) {
        engine.exitLookMode();
        const slug = storeSlug(action.storeName);
        const params = new URLSearchParams({ toko: action.storeId });
        if (action.productId) params.set("wear", action.productId);
        const targetMode = action.productId ? "camera" : "photo";
        router.push(`/simulation/${slug}/tryon/${targetMode}?${params.toString()}`);
        return true;
      }
      return false;
    }
    if (!storeId || action.storeId !== storeId) return false;
    if (action.type === "REFRESH_3D_STORE") {
      void refreshRack(action.focusCategory);
      return true;
    }
    if (action.type === "FOCUS_PRODUCT") {
      const productId = action.productId;
      // Detail dibuka setelah avatar tiba di rak, bukan saat masih berjalan.
      const openDetail = () => {
        if (!productId) return;
        void loadProducts(storeId)
          .then((items) => {
            const product = items.find((item) => item.id === productId);
            if (product) setSelected(product);
          })
          .catch(() => undefined);
      };
      if (action.focusCategory) {
        setAutoAnimLabel(`Berjalan menuju ${action.productName ?? "produk"}…`);
        engine.walkToCategory(action.focusCategory, openDetail);
      } else {
        openDetail();
      }
      return true;
    }
    if (action.type === "WALK_TO") {
      // Virty mengantar avatar berjalan; tutup panel detail agar pemandangan jelas.
      setSelected(null);
      if (action.destination === "cashier") {
        setAutoAnimLabel("Berjalan menuju meja kasir…");
        engine.walkToCashier();
      } else if (action.destination === "fitting_room") {
        setAutoAnimLabel("Berjalan menuju ruang coba…");
        engine.walkToFittingRoom();
      } else if (action.destination === "entrance") {
        setAutoAnimLabel("Berjalan menuju pintu masuk…");
        engine.walkToMain();
      } else if (action.focusCategory) {
        setAutoAnimLabel(`Berjalan menuju rak ${CATEGORY_BY_ID[action.focusCategory]?.label ?? ""}…`);
        engine.walkToCategory(action.focusCategory);
      }
      return true;
    }
    if (action.type === "ADD_TO_CART") {
      if (!action.productId) return true;
      const productId = action.productId;
      const quantity = Math.max(1, Math.min(action.quantity ?? 1, MAX_UNITS_PER_LINE));
      setSelected(null);
      setCartOpen(false);
      setStudioOpen(false);
      setDesignerOpen(false);
      setCheckoutOpen(false);
      void loadProducts(storeId)
        .then(async (items) => {
          const product = items.find((item) => item.id === productId);
          if (!product) {
            setNotice("Produk itu sudah tidak ada di rak.");
            return;
          }
          const currentCart = cartItemsRef.current;
          const inCart = currentCart.filter((item) => item.id === product.id).length;
          const available = Math.max(0, product.stock - inCart);
          if (available <= 0) {
            setNotice(`Stok ${product.name} sudah habis di keranjang.`);
            return;
          }
          const count = Math.min(quantity, available);
          const item: BoutiqueProduct = { ...product, selectedSize: action.size || undefined };
          await engine.restoreUploadedProducts([product]);
          setAutoAnimLabel(`Mengambil ${product.name} ke keranjang…`);
          const started = engine.walkAndTakeProductToCart(product.id, count, {
            onItemTaken: () => {
              const nextCart = [...cartItemsRef.current, item];
              cartItemsRef.current = nextCart;
              persistCart(nextCart);
            },
            onComplete: () => {
              setNotice(
                `${count > 1 ? `${count}× ` : ""}${product.name}${action.size ? ` (${action.size})` : ""} masuk keranjang.`,
              );
            },
          });
          if (!started) {
            const nextCart = [...cartItemsRef.current, ...Array.from({ length: count }, () => item)];
            cartItemsRef.current = nextCart;
            persistCart(nextCart);
            engine.syncCart(nextCart);
            if (action.focusCategory) engine.walkToCategory(action.focusCategory);
            setNotice(
              `${count > 1 ? `${count}× ` : ""}${product.name}${action.size ? ` (${action.size})` : ""} masuk keranjang.`,
            );
          }
        })
        .catch(() => setNotice("Keranjang belum bisa diisi. Coba lagi."));
      return true;
    }
    if (action.type === "TRY_ON") {
      const slug = store ? storeSlug(store.name) : "butik-danau";
      const go = (cart: BoutiqueProduct[]) => {
        const saved = saveStoredCart(cart, storeId);
        if (!saved.ok) {
          setError(saved.message);
          return;
        }
        const params = new URLSearchParams();
        if (store) params.set("toko", store.id);
        if (action.productId) params.set("wear", action.productId);
        const query = params.toString();
        const targetMode = action.productId ? "camera" : "photo";
        router.push(`/simulation/${slug}/tryon/${targetMode}${query ? `?${query}` : ""}`);
      };
      if (action.productId && !cartItems.some((item) => item.id === action.productId)) {
        const productId = action.productId;
        void loadProducts(storeId)
          .then((items) => {
            const product = items.find((item) => item.id === productId);
            if (!product || product.stock <= 0) {
              go(cartItems);
              return;
            }
            const nextCart = [...cartItems, product];
            persistCart(nextCart);
            engine.syncCart(nextCart);
            go(nextCart);
          })
          .catch(() => go(cartItems));
      } else {
        go(cartItems);
      }
      return true;
    }
    if (action.type === "UPDATE_CART") {
      if (!action.productId) return true;
      const productId = action.productId;
      const size = action.size ?? "";
      // Cocokkan baris keranjang: ukuran persis, atau baris tanpa ukuran
      // (produk satu ukuran yang dimasukkan manual tanpa memilih ukuran).
      const lineOf = (item: BoutiqueProduct) =>
        item.id === productId && ((item.selectedSize ?? "") === size || !item.selectedSize);
      const lineItems = cartItems.filter(lineOf);
      const sample = lineItems[0];
      if (!sample) {
        setNotice("Produk itu belum ada di keranjang.");
        return true;
      }
      const target = Math.max(0, Math.min(action.quantity ?? 0, MAX_UNITS_PER_LINE, sample.stock));
      let nextCart: BoutiqueProduct[];
      if (target === 0) {
        nextCart = cartItems.filter((item) => !lineOf(item));
      } else if (target >= lineItems.length) {
        nextCart = [...cartItems, ...Array.from({ length: target - lineItems.length }, () => sample)];
      } else {
        let toRemove = lineItems.length - target;
        nextCart = [...cartItems];
        for (let index = nextCart.length - 1; index >= 0 && toRemove > 0; index -= 1) {
          if (lineOf(nextCart[index])) {
            nextCart.splice(index, 1);
            toRemove -= 1;
          }
        }
      }
      persistCart(nextCart);
      engine.syncCart(nextCart);
      setNotice(target === 0 ? `${sample.name} dihapus dari keranjang.` : `Jumlah ${sample.name} kini ${target} pcs.`);
      return true;
    }
    if (action.type === "REMOVE_FROM_CART") {
      if (!action.productId) return true;
      const productId = action.productId;
      const size = action.size ?? "";
      const removes = (item: BoutiqueProduct) =>
        item.id === productId && (!size || (item.selectedSize ?? "") === size || !item.selectedSize);
      const nextCart = cartItems.filter((item) => !removes(item));
      if (nextCart.length === cartItems.length) {
        setNotice("Produk itu tidak ada di keranjang.");
        return true;
      }
      persistCart(nextCart);
      engine.syncCart(nextCart);
      setNotice("Produk dihapus dari keranjang.");
      return true;
    }
    if (action.type === "CLEAR_CART") {
      persistCart([]);
      engine.syncCart([]);
      setNotice("Keranjang dikosongkan.");
      return true;
    }
    if (action.type === "STORE_UPDATED") {
      void refreshRack();
      router.refresh();
      setNotice("Profil/tampilan toko diperbarui oleh Virty.");
      return true;
    }
    if (action.type === "STORE_DELETED") {
      router.push("/dashboard");
      return true;
    }
    if (action.type === "OPEN_CART") {
      cartReturnsToLook.current = lookLockedRef.current;
      setSelected(null);
      setCartOpen(true);
      return true;
    }
    if (action.type === "EXIT_STORE") {
      setPendingMapFocus(storeId);
      router.push("/dashboard");
      return true;
    }
    return action.type === "VISIT_STORE";
  });

  // Aksi Virty yang diucapkan di halaman lain (mis. "masukkan ke keranjang"
  // dari Dashboard) dijalankan begitu toko ini siap dan keranjang terpulihkan.
  const queuedActionDone = useRef(false);
  useEffect(() => {
    if (queuedActionDone.current || !storeId || loadingSamples) return;
    const queued = consumeQueuedVirtyAction(storeId);
    if (!queued) return;
    queuedActionDone.current = true;
    runVirtyAction(queued);
  }, [storeId, loadingSamples, cartItems]);

  const showVirty = Boolean(store && !embedded && !cartOpen && !checkoutOpen);
  const ShellTag = embedded ? "div" : "main";

  // Pilihan mode kontrol manual (Level 3): tombol di header siklus
  // Otomatis → Sentuh → Keyboard+mouse, mengalahkan deteksi aksesori.
  const nextInputMode = inputMode === "auto" ? "touch" : inputMode === "touch" ? "desktop" : "auto";
  const inputModeLabel = inputMode === "auto" ? "Otomatis" : inputMode === "touch" ? "Sentuh" : "Keyboard + mouse";
  const InputModeIcon = inputMode === "auto" ? MonitorSmartphone : inputMode === "touch" ? Smartphone : Keyboard;

  return (
    <ShellTag className={`boutique-shell${hasExternalInput ? " boutique-shell--external-input" : ""}`}>
      <div
        ref={viewportRef}
        className="boutique-viewport"
        tabIndex={0}
        role="application"
        aria-label="Butik Virtualy 3D dengan sudut pandang orang pertama. Mode FPS aktif secara default: gerakkan mouse untuk menoleh, W A S D untuk berjalan, klik produk untuk membuka detail, dan Esc untuk melepas kursor. Di layar sentuh, geser layar untuk menoleh dan pakai joystick kiri bawah untuk berjalan."
      />

      {isPortraitBlocked ? (
        <div
          className={`boutique-landscape-guard${
            landscapeGuardVariant === "inline" ? " boutique-landscape-guard--inline" : ""
          }`}
          role="alert"
        >
          <div className="boutique-landscape-guard__body">
            <span className="boutique-landscape-guard__icon" aria-hidden="true">
              <RefreshCw className="boutique-landscape-guard__arc" />
              <Smartphone className="boutique-landscape-guard__phone" />
            </span>
            <p className="boutique-landscape-guard__title">
              <span>Putar perangkatmu</span>
              <small>Butik 3D paling nyaman dijelajahi dalam posisi mendatar</small>
            </p>
          </div>
          {landscapeGuardVariant === "standalone" ? (
            <Link
              href="/dashboard"
              onClick={() => {
                // `storeId` bisa undefined saat toko gagal dimuat, dan overlay ini
                // tetap tampil agar user tidak terjebak di layar kosong.
                if (storeId) setPendingMapFocus(storeId);
              }}
              className="boutique-landscape-guard__back"
            >
              Kembali ke peta
            </Link>
          ) : onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="boutique-landscape-guard__back"
            >
              {landscapeGuardVariant === "inline" ? "Lanjut ke footer ↓" : "Kembali"}
            </button>
          ) : null}
        </div>
      ) : null}

      <header
        className={`boutique-header${autoAnimating ? " boutique-header--locked" : ""}`}
        inert={autoAnimating}
        aria-disabled={autoAnimating || undefined}
      >
        {store ? (
          <div className="boutique-brand boutique-brand--store">
            <Link
              href="/dashboard"
              onClick={() => setPendingMapFocus(store.id)}
              className="boutique-back"
              aria-label="Kembali ke peta dashboard"
            >
              <ArrowLeft aria-hidden="true" />
              <span className="action-button__label">Peta</span>
            </Link>
            <StoreSwitcher storeId={store.id} storeName={store.name} ratingLabel={store.ratingLabel} />
          </div>
        ) : !embedded ? (
          <div className="boutique-brand boutique-brand--store">
            <Link
              href="/dashboard"
              className="boutique-back"
              aria-label="Kembali ke peta dashboard"
            >
              <ArrowLeft aria-hidden="true" />
              <span className="action-button__label">Peta</span>
            </Link>
            <StoreSwitcher storeId="" storeName="Butik Danau" ratingLabel="Simulasi contoh" />
          </div>
        ) : (
          <div className="boutique-brand">
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                className="action-button"
                aria-label="Kembali ke landing page"
                data-tooltip="Kembali"
              >
                <ArrowLeft aria-hidden="true" />
              </button>
            ) : null}
            <Link href="/" className="boutique-wordmark" aria-label="Virtualy, kembali ke beranda">
              virtualy<span className="boutique-wordmark__dot">.</span>
            </Link>
          </div>
        )}
        <div className="boutique-actions">
          {store || !embedded ? null : (
            <span className="boutique-store">
              <MapPin aria-hidden="true" />
              <span>Butik Danau</span>
            </span>
          )}
          <button
            className="action-button cart-toggle"
            type="button"
            data-tour="boutique-cart"
            onClick={() => (cartOpen ? closeCart() : setCartOpen(true))}
            aria-expanded={cartOpen}
            aria-label={`Keranjang belanja, ${cartItems.length} produk`}
            data-tooltip="Keranjang"
          >
            <ShoppingBasket aria-hidden="true" />
            {cartItems.length > 0 ? <span className="cart-count">{cartItems.length}</span> : null}
          </button>
          <div className="boutique-action-group" data-tour="boutique-owner-tools">
            {store ? null : (
            <button
              className="action-button"
              type="button"
              onClick={reloadSamples}
              disabled={loadingSamples}
              aria-label={loadingSamples ? "Memuat koleksi contoh" : "Muat contoh"}
              data-tooltip={loadingSamples ? "Memuat koleksi…" : "Muat contoh"}
            >
              <RefreshCw className={loadingSamples ? "is-spinning" : ""} aria-hidden="true" />
            </button>
            )}
            {store ? null : (
            <button
              className="action-button action-button--danger"
              type="button"
              onClick={clearStore}
              disabled={loadingSamples || productCount === 0}
              aria-label="Kosongkan toko"
              data-tooltip="Kosongkan rak"
            >
              <Trash2 aria-hidden="true" />
            </button>
            )}
            {canEdit ? (
            <button
              className="action-button"
              type="button"
              onClick={() => {
                setCartOpen(false);
                setDesignerOpen(true);
              }}
              aria-expanded={designerOpen}
              aria-label="Desain toko 3D"
              data-tooltip="Desain toko"
            >
              <Palette aria-hidden="true" />
            </button>
            ) : null}
            {canEdit ? (
            <button
              className="action-button action-button--primary"
              type="button"
              onClick={() => setStudioOpen(true)}
              disabled={loadingSamples}
              aria-label={`Tambah produk, maksimal ${MAX_PRODUCTS_PER_CATEGORY} per kategori`}
              data-tooltip="Tambah produk"
            >
              <Plus aria-hidden="true" />
            </button>
            ) : null}
          </div>
          <div className="boutique-action-group" data-tour="boutique-view-tools">
            <button
              className="action-button"
              type="button"
              onClick={() => setInputMode(nextInputMode)}
              aria-label={`Mode kontrol: ${inputModeLabel}. Ketuk untuk mengganti.`}
              data-tooltip={`Mode kontrol: ${inputModeLabel}`}
            >
              <InputModeIcon aria-hidden="true" />
            </button>
            <button
              className="action-button"
              type="button"
              onClick={tour.restart}
              aria-label="Panduan butik 3D"
              data-tooltip="Panduan"
            >
              <HelpCircle aria-hidden="true" />
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {store && !loadingSamples && productCount === 0 ? (
        <section className="boutique-status" aria-live="polite">
          <Armchair aria-hidden="true" />
          <span>Toko ini belum memajang produk apa pun</span>
          {store.isOwner ? (
            <button type="button" className="status-cta" onClick={() => setStudioOpen(true)}>
              <Plus aria-hidden="true" /> Tambah produk pertama ke rak
            </button>
          ) : null}
        </section>
      ) : null}
      {cartOpen ? (
        <aside className="cart-panel" aria-label="Isi keranjang belanja">
          <div className="cart-panel__header">
            <div>
              <strong>Keranjang belanja</strong>
              <small>{cartItems.length} produk · pajangan tetap di rak</small>
            </div>
            <button type="button" onClick={closeCart} aria-label="Tutup keranjang">
              <X aria-hidden="true" />
            </button>
          </div>
          {cartLines.length === 0 ? (
            <p className="cart-panel__empty">Dekati produk maksimal 2 meter, klik produk, lalu masukkan ke keranjang.</p>
          ) : (
            <ul className="cart-panel__list">
              {cartLines.map(({ key, product, size, quantity }) => (
                <li key={key}>
                  <span className="cart-item__thumb" aria-hidden="true">
                    {product.appearance.patternTexture ? (
                      <img src={product.appearance.patternTexture} alt="" />
                    ) : (
                      <span
                        className="cart-item__thumb-colors"
                        style={{
                          background: `linear-gradient(135deg, ${product.appearance.primaryColor} 0 55%, ${product.appearance.secondaryColor} 55% 100%)`,
                        }}
                      />
                    )}
                  </span>
                  <div className="cart-item__body">
                    <strong>{product.name}</strong>
                    <dl className="cart-item__facts">
                      <div>
                        <dt>Jenis</dt>
                        <dd>{CATEGORY_BY_ID[product.category].label}</dd>
                      </div>
                      <div>
                        <dt>Warna</dt>
                        <dd className="cart-item__colors">
                          <i style={{ backgroundColor: product.appearance.primaryColor }} title={product.appearance.primaryColor} />
                          <i style={{ backgroundColor: product.appearance.secondaryColor }} title={product.appearance.secondaryColor} />
                        </dd>
                      </div>
                      <div>
                        <dt>Ukuran</dt>
                        <dd>{size ?? (parseSizes(product.sizes).length ? "Belum dipilih" : "-")}</dd>
                      </div>
                      <div>
                        <dt>Harga</dt>
                        <dd>{formatRupiah(finalPrice(product) * quantity)}</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="cart-item__side">
                    <div className="qty-stepper qty-stepper--compact" role="group" aria-label={`Jumlah ${product.name}`}>
                      <button
                        type="button"
                        onClick={() => changeLineQuantity(key, -1)}
                        disabled={quantity <= 1}
                        aria-label="Kurangi satu"
                      >
                        <Minus aria-hidden="true" />
                      </button>
                      <output aria-live="polite">{quantity}</output>
                      <button
                        type="button"
                        onClick={() => changeLineQuantity(key, 1)}
                        disabled={cartItems.filter((item) => item.id === product.id).length >= product.stock}
                        aria-label="Tambah satu"
                      >
                        <Plus aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      className="cart-item__remove"
                      type="button"
                      onClick={() => removeLine(key)}
                      aria-label={`Hapus ${product.name} dari keranjang`}
                      title="Hapus dari keranjang"
                    >
                      <Trash2 aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {cartLines.length > 0 ? (
            <footer className="cart-panel__checkout">
              <div className="cart-panel__total">
                <span>Total</span>
                <strong>{formatRupiah(cartTotal)}</strong>
              </div>
              {loginToPayHref ? (
                <Link className="primary-button" href={loginToPayHref}>
                  <LogIn aria-hidden="true" /> Masuk untuk membayar
                </Link>
              ) : cashierNearby ? (
                <button className="primary-button" type="button" onClick={openCheckout}>
                  <ScanLine aria-hidden="true" /> Checkout di kasir
                </button>
              ) : (
                <button className="primary-button" type="button" onClick={goToCashier}>
                  <Navigation aria-hidden="true" /> Arahkan ke kasir
                </button>
              )}
              {payBlockedReason ? (
                <small>{payBlockedReason}</small>
              ) : loginToPayHref ? (
                <small>Masuk atau daftar dulu untuk membayar. Keranjangmu tetap tersimpan.</small>
              ) : (
                <small>Bayar di meja kasir: QRIS, VA bank, e-wallet, dan kartu lewat Midtrans.</small>
              )}
            </footer>
          ) : null}
        </aside>
      ) : null}

      {!loadingSamples && report?.failed.length ? (
        <aside className="asset-notice" role="status">
          <strong>{report.loaded === 0 ? "Aset pakaian belum tersedia" : `${report.failed.length} aset belum dimuat`}</strong>
          <p>
            Ruang dan rak siap dijelajahi. Tambahkan GLB ke <code>public/models/templates/</code> dengan generator aset proyek, lalu pilih Muat contoh.
          </p>
          <details>
            <summary>Lihat detail aset</summary>
            <ul>
              {report.failed.map((failure) => (
                <li key={failure.category}><code>{failure.file}</code><span>{failure.message}</span></li>
              ))}
            </ul>
          </details>
        </aside>
      ) : null}

      {error ? (
        <div className="boutique-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Tutup pesan"><X aria-hidden="true" /></button>
        </div>
      ) : null}

      {notice ? (
        <div className="boutique-toast" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Tutup notifikasi"><X aria-hidden="true" /></button>
        </div>
      ) : null}

      {selected ? (
        <aside className="product-card" aria-label="Detail produk terpilih">
          <button
            className="product-card__close"
            type="button"
            onClick={closeProductCard}
            aria-label="Tutup detail produk"
          >
            <X aria-hidden="true" />
          </button>
          <p className="product-card__category">Unit {CATEGORY_BY_ID[selected.category].unit} · {CATEGORY_BY_ID[selected.category].label}</p>
          <div className="product-card__media">
            <GarmentPreview
              category={selected.category}
              appearance={selected.appearance}
              theme={resolvedTheme}
              reducedMotion={reducedMotion}
              autoRotate
            />
            {selected.imageUrl ? (
              // Foto asli pemilik toko berdampingan dengan versi 3D-nya.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={selected.imageUrl} alt={`Foto asli ${selected.name}`} className="product-card__photo-thumb" />
            ) : null}
          </div>
          <h2>{selected.name}</h2>
          <p className="product-card__price">
            {selected.discountPercent ? (
              <>
                <strong>{formatRupiah(finalPrice(selected))}</strong>
                <s>{formatRupiah(selected.price)}</s>
                <span className="product-card__discount">-{selected.discountPercent}%</span>
              </>
            ) : (
              <strong>{formatRupiah(selected.price)}</strong>
            )}
          </p>
          <p className="product-card__meta">
            {selected.colorName ? `${selected.colorName} · ` : ""}
            {selected.stock <= 0 ? "Stok habis" : `Stok ${selected.stock}`}
            {selectedInCart > 0 ? ` · ${selectedInCart} di keranjang` : ""}
          </p>
          <div className="product-card__swatches" aria-label="Warna produk">
            <span style={{ backgroundColor: selected.appearance.primaryColor }} title={selected.appearance.primaryColor} />
            <span style={{ backgroundColor: selected.appearance.secondaryColor }} title={selected.appearance.secondaryColor} />
            <small>{selected.appearance.textureMode === "plain" ? "Kain polos" : selected.appearance.textureMode === "pattern" ? "Motif berulang" : "Sablon depan"}</small>
          </div>
          {selectedSizes.length > 0 ? (
            <div className="size-picker" role="radiogroup" aria-label="Pilih ukuran">
              <span>Ukuran</span>
              <div>
                {selectedSizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    role="radio"
                    aria-checked={pickSize === size}
                    className={pickSize === size ? "is-active" : undefined}
                    onClick={() => setPickSize(size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {maxPick > 0 ? (
            <div className="qty-row">
              <span>Jumlah</span>
              <div className="qty-stepper" role="group" aria-label="Jumlah yang dibeli">
                <button
                  type="button"
                  onClick={() => setPickQuantity((value) => Math.max(1, value - 1))}
                  disabled={pickQuantity <= 1}
                  aria-label="Kurangi jumlah"
                >
                  <Minus aria-hidden="true" />
                </button>
                <output aria-live="polite">{Math.min(pickQuantity, maxPick)}</output>
                <button
                  type="button"
                  onClick={() => setPickQuantity((value) => Math.min(maxPick, value + 1))}
                  disabled={pickQuantity >= maxPick}
                  aria-label="Tambah jumlah"
                >
                  <Plus aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}
          <button
            className="primary-button cart-add-button"
            type="button"
            onClick={addToCart}
            disabled={maxPick <= 0 || (selectedSizes.length > 1 && !pickSize)}
          >
            <ShoppingBasket aria-hidden="true" />
            {selected.stock <= 0
              ? "Stok habis"
              : maxPick <= 0
                ? "Stok sudah di keranjang"
                : selectedSizes.length > 1 && !pickSize
                  ? "Pilih ukuran dulu"
                  : "Masukkan keranjang"}
          </button>
          <button className="text-button" type="button" onClick={() => goToCategory(selected.category)}>
            Lihat di rak
          </button>
          <button
            className="text-button text-button--danger"
            hidden={!canEdit}
            type="button"
            onClick={async () => {
              if (!selected.isSample) {
                try {
                  await deleteProduct(selected.id, storeId);
                } catch (reason: unknown) {
                  setError(reason instanceof Error ? reason.message : String(reason));
                  return;
                }
              }
              engineRef.current?.removeProduct(selected.id);
              const remainingCount = engineRef.current?.getProductCount() ?? 0;
              setProductCount(remainingCount);
              setReport((current) => (current ? { ...current, loaded: remainingCount } : current));
              setNotice(`${selected.name} dihapus dari rak.`);
              closeProductCard();
            }}
          >
            <Trash2 aria-hidden="true" /> Hapus dari rak
          </button>
        </aside>
      ) : null}

      {autoAnimating ? (
        <div className="boutique-autowalk-pill" role="status" aria-live="polite">
          <Navigation aria-hidden="true" />
          <span>{autoAnimLabel}</span>
        </div>
      ) : null}

      {fittingRoomNearby && !autoAnimating ? (
        <button className="fitting-room-action" type="button" onClick={enterFittingRoom}>
          <DoorOpen aria-hidden="true" />
          <span>
            <strong>Masuk ruang coba</strong>
            <small>Coba {cartItems.length} produk dari keranjang</small>
          </span>
        </button>
      ) : null}

      {!autoAnimating && cashierNearby && cartItems.length > 0 && !checkoutOpen ? (
        <button className="fitting-room-action cashier-action" type="button" onClick={openCheckout}>
          <ScanLine aria-hidden="true" />
          <span>
            <strong>Bayar di kasir</strong>
            <small>Tekan Enter atau klik meja kasir · {formatRupiah(cartTotal)}</small>
          </span>
        </button>
      ) : !autoAnimating && !cashierNearby && cartItems.length > 0 && !fittingRoomNearby && !checkoutOpen && !cartOpen && !selected ? (
        <button className="fitting-room-action cashier-action cashier-action--goto" type="button" onClick={goToCashier}>
          <Navigation aria-hidden="true" />
          <span>
            <strong>Ke kasir</strong>
            <small>{cartItems.length} produk · ikuti panah biru</small>
          </span>
        </button>
      ) : null}

      <TouchJoystick
        hidden={Boolean(selected) || cartOpen || studioOpen || checkoutOpen || designerOpen || tour.open || isPortraitBlocked || loadingSamples || autoAnimating}
        onMove={moveWithStick}
      />

      <aside data-tour="boutique-controls" className={`control-guide${showVirty ? " control-guide--with-virty" : ""}`} aria-label="Panduan kontrol butik">
        <div className="control-guide__wasd" aria-hidden="true">
          <kbd>W</kbd>
          <div className="control-guide__row">
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd>
          </div>
        </div>
        <ul className="control-guide__actions">
          {lookLocked ? (
            <>
              <li><kbd>Klik</kbd><span>Interact</span></li>
              <li><kbd>Mouse</kbd><span>Menoleh</span></li>
              <li><kbd>Q</kbd><kbd>E</kbd><span>Putar</span></li>
              <li><kbd>Shift</kbd><span>Lari</span></li>
              <li><kbd>F</kbd><span>Keranjang</span></li>
              {cashierNearby ? <li><kbd>Enter</kbd><span>Bayar</span></li> : null}
              <li><kbd>Esc</kbd><span>Lepas kursor</span></li>
            </>
          ) : (
            <>
              <li><kbd>Klik</kbd><span>Mode FPS</span></li>
              <li><kbd>Seret</kbd><span>Menoleh</span></li>
              <li><kbd>Q</kbd><kbd>E</kbd><span>Putar</span></li>
              <li><kbd>Shift</kbd><span>Lari</span></li>
            </>
          )}
        </ul>
      </aside>

      <ProductStudio open={studioOpen} onClose={closeStudio} onDisplay={displayProduct} />

      <StoreDesigner
        open={designerOpen && canEdit}
        storeName={storeName}
        theme={savedTheme}
        onPreview={previewTheme}
        onSave={saveDesign}
        onReset={resetDesign}
        onClose={closeDesigner}
      />

      <CashierCheckout
        open={checkoutOpen}
        storeId={isRemoteStore(storeId) ? storeId : undefined}
        storeName={store?.name ?? "Butik Danau"}
        lines={cartLines}
        blockedReason={payBlockedReason}
        loginHref={loginToPayHref}
        onClose={closeCheckout}
        onOrderPlaced={handleOrderPlaced}
        onPaid={handlePaid}
      />

      {showVirty ? (
        <VirtyWidget
          getContext={virtyContext}
          canManageProducts={Boolean(store?.isOwner) && isRemoteStore(storeId)}
          anchorClassName="bottom-4 right-4"
          interactionLocked={autoAnimating}
        />
      ) : null}

      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={tourSteps.length}
        direction={tour.direction}
        instant={tour.instant}
        targetBox={tour.targetBox}
        viewport={tour.viewport}
        onNext={() => tour.next(false)}
        onPrev={() => tour.prev(false)}
        onGoTo={tour.goTo}
        onSkip={tour.skip}
      />
    </ShellTag>
  );
}
