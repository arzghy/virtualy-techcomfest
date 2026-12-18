"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, ImagePlus, ShoppingBasket } from "lucide-react";
import { LandingWordmark } from "@/components/landing/LandingHeaderControls";
import { ThemeToggle } from "@/components/theme-toggle";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { TourTriggerButton } from "@/components/tour/TourTriggerButton";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { TRYON_TOUR_KEY, buildTryOnTourSteps } from "@/components/tour/boutique-tour-steps";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { type BoutiqueProduct } from "@/store3d/catalog";
import { getStoreBySlug } from "@/dashboard/stores";
import { loadStoredCart, markFittingRoomReturn, saveStoredCart } from "@/store3d/storage";
import { isRemoteStore, loadProducts } from "@/store3d/product-repository";
import { useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import { TRY_ON_SLOTS, slotForCategory, type TryOnSlot } from "@/fitting/TryOnEngine";
import { CameraFittingRoom, type CameraFittingRoomHandle } from "./CameraFittingRoom";
import { PhotoFittingRoom, type PhotoFittingRoomHandle } from "./PhotoFittingRoom";
import { EMPTY_WORN, buildTryOnHref, type FittingMode, type WornState } from "./tryon-utils";

export function TryOnExperience({
  mode,
  storeName,
  storeSlug,
  storeId,
}: {
  mode: FittingMode;
  storeName: string;
  storeSlug: string;
  storeId?: string;
}) {
  const router = useRouter();
  const cameraRef = useRef<CameraFittingRoomHandle>(null);
  const photoRef = useRef<PhotoFittingRoomHandle>(null);

  const [cartItems, setCartItems] = useState<BoutiqueProduct[]>([]);
  const [worn, setWorn] = useState<WornState>(EMPTY_WORN);
  const [virtyNotice, setVirtyNotice] = useState<string | null>(null);
  const [hdConfigured, setHdConfigured] = useState<boolean | null>(null);
  const [autoCameraOp, setAutoCameraOp] = useState<"on" | "flip" | null>(null);

  // Nama toko tersimpan di API/localStorage, jadi nama pasti baru diketahui setelah mount.
  const defaultHref = storeSlug && storeSlug !== "butik-danau" ? `/simulation/${storeSlug}` : "/simulation";
  const [visit, setVisit] = useState({ name: storeName, href: defaultHref });
  const [cartScope, setCartScope] = useState<string | undefined>(storeId);
  const [storeProducts, setStoreProducts] = useState<BoutiqueProduct[] | null>(null);
  const [productError, setProductError] = useState<string | null>(null);

  const tourSteps = useMemo(() => buildTryOnTourSteps(mode), [mode]);
  const tour = useSpotlightTour({
    storageKey: TRYON_TOUR_KEY,
    steps: tourSteps,
    syncDeps: [mode],
  });

  useEffect(() => {
    let active = true;
    setStoreProducts(null);
    setProductError(null);
    loadProducts(cartScope)
      .then((items) => {
        if (active) setStoreProducts(items);
      })
      .catch((reason: unknown) => {
        if (active) setProductError(reason instanceof Error ? reason.message : "Produk toko belum bisa dimuat.");
      });
    return () => {
      active = false;
    };
  }, [cartScope]);

  useEffect(() => {
    let active = true;
    getStoreBySlug(storeSlug)
      .then((store) => {
        if (!active || !store) return;
        setVisit({ name: store.name, href: `/simulation/${storeSlug}` });
        if (!storeId) setCartScope(store.id);
      })
      .catch(() => {
        // Tanpa data toko, ruang coba tetap memakai nama dari URL.
      });
    return () => {
      active = false;
    };
  }, [storeSlug, storeId]);

  useEffect(() => {
    const items = loadStoredCart(cartScope);
    setCartItems(items);
    let cancelled = false;
    fetch("/api/tryon-photo")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { configured?: boolean } | null) => {
        if (!cancelled) setHdConfigured(Boolean(body?.configured));
      })
      .catch(() => {
        if (!cancelled) setHdConfigured(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cartScope]);

  useEffect(() => {
    const onPopState = () => {
      markFittingRoomReturn(storeSlug);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [storeSlug]);

  const cartGroups = Array.from(
    cartItems
      .reduce((groups, item) => {
        const current = groups.get(item.id);
        if (current) current.quantity += 1;
        else groups.set(item.id, { product: item, quantity: 1 });
        return groups;
      }, new Map<string, { product: BoutiqueProduct; quantity: number }>())
      .values(),
  );

  // Virty bisa mengarahkan ke ruang coba dengan ?wear=<productId>, ?cam=on|flip, atau ?upload=1.
  const camApplied = useRef(false);
  const wearApplied = useRef(false);
  const uploadApplied = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cam = params.get("cam");
    if (!camApplied.current && (cam === "on" || cam === "flip")) {
      camApplied.current = true;
      setAutoCameraOp(cam);
      params.delete("cam");
      const nextQuery = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`);
    }
    const upload = params.get("upload");
    if (!uploadApplied.current && upload === "1" && mode === "photo") {
      uploadApplied.current = true;
      params.delete("upload");
      const nextQuery = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`);
      window.setTimeout(() => photoRef.current?.openPhotoPicker(), 80);
    }
    const wear = params.get("wear");
    if (wearApplied.current || !wear) return;
    const fromCart = cartItems.find((item) => item.id === wear);
    if (fromCart) {
      wearApplied.current = true;
      setWorn((current) => ({ ...current, [slotForCategory(fromCart.category)]: fromCart.id }));
      return;
    }
    const fromStore = storeProducts?.find((item) => item.id === wear && item.stock > 0);
    if (fromStore) {
      wearApplied.current = true;
      const nextCart = [...cartItems, fromStore];
      if (saveStoredCart(nextCart, cartScope).ok) setCartItems(nextCart);
      setWorn((current) => ({ ...current, [slotForCategory(fromStore.category)]: fromStore.id }));
    }
  }, [cartItems, storeProducts, cartScope, mode]);

  const handleAutoCameraHandled = useCallback(() => setAutoCameraOp(null), []);

  // Virty hadir di ruang coba: lepas pakaian, ganti pakaian, kendalikan kamera, kembali ke toko.
  const virtyContext = useCallback(
    (): VirtyContext => {
      const lines = new Map<string, { product: BoutiqueProduct; quantity: number }>();
      for (const item of cartItems) {
        const key = `${item.id}|${item.selectedSize ?? ""}`;
        const current = lines.get(key);
        if (current) current.quantity += 1;
        else lines.set(key, { product: item, quantity: 1 });
      }
      return {
        active_view: "tryon",
        active_store_id: isRemoteStore(cartScope) ? cartScope : undefined,
        cart: Array.from(lines.values()).map(({ product, quantity }) => ({
          product_id: product.id,
          name: product.name,
          size: product.selectedSize ?? "",
          quantity,
        })),
        worn: TRY_ON_SLOTS.flatMap((slot) => {
          const productId = worn[slot];
          if (!productId) return [];
          const product = cartItems.find((item) => item.id === productId);
          return [{ slot, product_id: productId, name: product?.name ?? productId }];
        }),
      };
    },
    [cartScope, cartItems, worn],
  );

  useEffect(() => {
    if (!virtyNotice) return;
    const timer = window.setTimeout(() => setVirtyNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [virtyNotice]);

  const activeRouteStoreId = storeId ?? (isRemoteStore(cartScope) ? cartScope : undefined);

  useVirtyActions((action) => {
    // Bila aksi ditujukan ke toko lain, hentikan kamera dan serahkan navigasi ke VirtyWidget.
    if (
      action.storeId &&
      activeRouteStoreId &&
      action.storeId !== activeRouteStoreId &&
      (action.type === "VISIT_STORE" ||
        action.type === "FOCUS_PRODUCT" ||
        action.type === "ADD_TO_CART" ||
        action.type === "TRY_ON" ||
        action.type === "UPDATE_CART" ||
        action.type === "REMOVE_FROM_CART" ||
        action.type === "CLEAR_CART")
    ) {
      cameraRef.current?.stopCamera();
      return false;
    }
    if (action.type === "UPLOAD_TRYON_PHOTO") {
      if (mode === "photo") {
        photoRef.current?.openPhotoPicker();
      } else {
        cameraRef.current?.stopCamera();
        router.push(buildTryOnHref(storeSlug, "photo", { storeId: activeRouteStoreId, upload: true }));
      }
      return true;
    }
    if (action.type === "REMOVE_GARMENT") {
      if (action.productId) {
        const productId = action.productId;
        setWorn((current) => {
          const next = { ...current };
          for (const slot of TRY_ON_SLOTS) {
            if (next[slot] === productId) next[slot] = null;
          }
          return next;
        });
      } else if (action.slot) {
        const slot = action.slot;
        setWorn((current) => ({ ...current, [slot]: null }));
      } else {
        setWorn(EMPTY_WORN);
      }
      return true;
    }
    if (action.type === "EXIT_TRYON") {
      cameraRef.current?.stopCamera();
      markFittingRoomReturn(storeSlug);
      router.push(visit.href);
      return true;
    }
    if (action.type === "TRY_ON") {
      if (!action.productId) {
        if (mode !== "camera") {
          router.push(buildTryOnHref(storeSlug, "camera", { storeId: activeRouteStoreId }));
        }
        return true;
      }
      const productId = action.productId;
      const wearAndShow = (items: BoutiqueProduct[]) => {
        const product = items.find((item) => item.id === productId);
        if (!product) {
          setVirtyNotice("Produk itu tidak ada di keranjang toko ini.");
          return;
        }
        setWorn((current) => ({ ...current, [slotForCategory(product.category)]: product.id }));
        if (mode !== "camera") {
          router.push(buildTryOnHref(storeSlug, "camera", { storeId: activeRouteStoreId, wear: product.id }));
        }
      };
      if (cartItems.some((item) => item.id === productId)) {
        wearAndShow(cartItems);
        return true;
      }
      void loadProducts(cartScope)
        .then((items) => {
          const product = items.find((item) => item.id === productId);
          if (!product || product.stock <= 0) {
            wearAndShow(cartItems);
            return;
          }
          const nextCart = [...cartItems, product];
          if (saveStoredCart(nextCart, cartScope).ok) setCartItems(nextCart);
          wearAndShow(nextCart);
        })
        .catch(() => wearAndShow(cartItems));
      return true;
    }
    if (action.type === "ADD_TO_CART") {
      if (!action.productId) return true;
      const productId = action.productId;
      const quantity = Math.max(1, Math.min(action.quantity ?? 1, 20));
      void loadProducts(cartScope)
        .then((items) => {
          const product = items.find((item) => item.id === productId);
          if (!product) {
            setVirtyNotice("Produk itu sudah tidak ada di rak.");
            return;
          }
          const inCart = cartItems.filter((item) => item.id === product.id).length;
          const available = Math.max(0, product.stock - inCart);
          if (available <= 0) {
            setVirtyNotice(`Stok ${product.name} sudah habis di keranjang.`);
            return;
          }
          const count = Math.min(quantity, available);
          const item: BoutiqueProduct = { ...product, selectedSize: action.size || undefined };
          const nextCart = [...cartItems, ...Array.from({ length: count }, () => item)];
          if (saveStoredCart(nextCart, cartScope).ok) setCartItems(nextCart);
          setVirtyNotice(`${count > 1 ? `${count}× ` : ""}${product.name} masuk keranjang.`);
        })
        .catch(() => setVirtyNotice("Keranjang belum bisa diisi. Coba lagi."));
      return true;
    }
    if (action.type === "UPDATE_CART" || action.type === "REMOVE_FROM_CART" || action.type === "CLEAR_CART") {
      const unwearIfGone = (nextCart: BoutiqueProduct[], productId: string) => {
        if (nextCart.some((item) => item.id === productId)) return;
        setWorn((current) => {
          const next = { ...current };
          for (const slot of TRY_ON_SLOTS) {
            if (next[slot] === productId) next[slot] = null;
          }
          return next;
        });
      };
      let nextCart: BoutiqueProduct[];
      if (action.type === "CLEAR_CART") {
        nextCart = [];
        setWorn(EMPTY_WORN);
        setVirtyNotice("Keranjang dikosongkan.");
      } else {
        if (!action.productId) return true;
        const productId = action.productId;
        const size = action.size ?? "";
        const lineOf = (item: BoutiqueProduct) =>
          item.id === productId && (!size || (item.selectedSize ?? "") === size || !item.selectedSize);
        if (action.type === "REMOVE_FROM_CART") {
          nextCart = cartItems.filter((item) => !lineOf(item));
          if (nextCart.length === cartItems.length) {
            setVirtyNotice("Produk itu tidak ada di keranjang.");
            return true;
          }
          setVirtyNotice("Produk dihapus dari keranjang.");
        } else {
          const lineItems = cartItems.filter(lineOf);
          const sample = lineItems[0];
          if (!sample) {
            setVirtyNotice("Produk itu belum ada di keranjang.");
            return true;
          }
          const target = Math.max(0, Math.min(action.quantity ?? 0, 20, sample.stock));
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
          setVirtyNotice(target === 0 ? `${sample.name} dihapus dari keranjang.` : `Jumlah ${sample.name} kini ${target} pcs.`);
        }
        unwearIfGone(nextCart, action.productId);
      }
      if (saveStoredCart(nextCart, cartScope).ok) setCartItems(nextCart);
      return true;
    }
    if (action.type === "CAMERA") {
      if (mode !== "camera") {
        if (action.cameraOp === "off") return true;
        router.push(
          buildTryOnHref(storeSlug, "camera", {
            storeId: activeRouteStoreId,
            cam: action.cameraOp === "flip" ? "flip" : "on",
          }),
        );
        return true;
      }
      cameraRef.current?.handleCameraAction(action.cameraOp);
      return true;
    }
    if (action.type === "TAKE_HD_PHOTO") {
      if (mode !== "camera") {
        setVirtyNotice("Pindah ke halaman Kamera terlebih dulu untuk mengambil Foto HD.");
        return true;
      }
      void cameraRef.current?.takeHdPhoto();
      return true;
    }
    if (action.type === "DOWNLOAD_PHOTO") {
      if (mode === "photo") photoRef.current?.download();
      else cameraRef.current?.download();
      return true;
    }
    return false;
  });

  const toggleWear = useCallback((product: BoutiqueProduct) => {
    const slot = slotForCategory(product.category);
    setWorn((current) => ({
      ...current,
      [slot]: current[slot] === product.id ? null : product.id,
    }));
  }, []);

  const removeSlot = useCallback((slot: TryOnSlot) => {
    setWorn((current) => ({ ...current, [slot]: null }));
  }, []);

  const addOutfitToCart = useCallback(
    (items: BoutiqueProduct[]): string | null => {
      for (const item of items) {
        const inCart = cartItems.filter((entry) => entry.id === item.id).length;
        if (inCart >= item.stock) return `Stok ${item.name} sudah habis di keranjang.`;
      }
      const nextCart = [...cartItems, ...items];
      const saved = saveStoredCart(nextCart, cartScope);
      if (!saved.ok) return saved.message;
      setCartItems(nextCart);
      return null;
    },
    [cartItems, cartScope],
  );

  const photoHref = buildTryOnHref(storeSlug, "photo", { storeId: activeRouteStoreId });
  const cameraHref = buildTryOnHref(storeSlug, "camera", { storeId: activeRouteStoreId });

  return (
    <main className="min-h-dvh bg-canvas-soft text-ink">
      {/* Navbar kapsul glassmorphism konsisten dengan Profil & Pesanan */}
      <header className="fixed inset-x-0 top-5 z-50 px-4 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3 rounded-full border border-white/25 bg-[#10131a]/80 px-4 py-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-xl backdrop-saturate-150">
            <Link
              href="/"
              onClick={() => cameraRef.current?.stopCamera()}
              aria-label="Virtualy, kembali ke landing page"
              className="pl-1.5 font-brand text-[22px] font-bold leading-none tracking-[-0.035em] text-white transition-opacity duration-150 hover:opacity-90"
            >
              <LandingWordmark dotClassName="text-[#8fcdf3]" />
            </Link>
            <div className="flex items-center gap-2">
              <TourTriggerButton tourKey={TRYON_TOUR_KEY} label="Panduan ruang coba" />
              <ThemeToggle className="!size-9 !rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition-colors hover:border-white/45 hover:bg-white/25 sm:!size-10" />
              <Link
                href={visit.href}
                onClick={() => {
                  cameraRef.current?.stopCamera();
                  markFittingRoomReturn(storeSlug);
                }}
                className="vy-btn inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[#4169e1] px-3 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#3558c7] active:scale-[0.97] sm:h-10 sm:px-5"
              >
                <ArrowLeft className="size-4" strokeWidth={1.7} aria-hidden="true" />
                <span className="hidden sm:inline">Kembali ke toko</span>
                <span className="sm:hidden">Toko</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1360px] px-4 pb-20 pt-24 sm:px-6 sm:pb-24 sm:pt-28 lg:px-8">
        <div className="mb-6 flex flex-col gap-3.5 sm:mb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-muted sm:text-sm">{visit.name}</p>
            <h1 className="truncate font-brand text-2xl font-bold tracking-tight text-ink sm:text-3xl">Ruang coba</h1>
          </div>

          <div className="flex items-center gap-2.5">
            <nav
              data-tour="tryon-mode"
              aria-label="Pilih halaman ruang coba"
              className="grid flex-1 grid-cols-2 gap-1 rounded-xl border border-line bg-surface p-1 shadow-sm sm:inline-flex sm:flex-none"
            >
              <Link
                href={photoHref}
                onClick={() => cameraRef.current?.stopCamera()}
                aria-current={mode === "photo" ? "page" : undefined}
                className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                  mode === "photo"
                    ? "bg-primary text-white shadow-[0_4px_12px_rgba(65,105,225,0.28)]"
                    : "text-muted hover:text-ink"
                }`}
              >
                <ImagePlus className="size-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span>Foto</span>
              </Link>
              <Link
                href={cameraHref}
                aria-current={mode === "camera" ? "page" : undefined}
                className={`inline-flex min-h-8 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm ${
                  mode === "camera"
                    ? "bg-primary text-white shadow-[0_4px_12px_rgba(65,105,225,0.28)]"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Camera className="size-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span>Kamera</span>
              </Link>
            </nav>

            <span
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink shadow-sm tabular-nums"
              aria-label={`${cartItems.length} barang di keranjang`}
              title={`${cartItems.length} barang di keranjang`}
            >
              <ShoppingBasket className="size-4 text-primary" strokeWidth={1.8} aria-hidden="true" />
              <span>{cartItems.length}</span>
            </span>
          </div>
        </div>

        {mode === "photo" ? (
          <PhotoFittingRoom
            ref={photoRef}
            products={storeProducts}
            productError={productError}
            configured={hdConfigured}
            storeName={visit.name}
            onAddToCart={addOutfitToCart}
          />
        ) : (
          <CameraFittingRoom
            ref={cameraRef}
            storeName={visit.name}
            storeSlug={storeSlug}
            storeId={activeRouteStoreId}
            visitHref={visit.href}
            cartGroups={cartGroups}
            cartItems={cartItems}
            worn={worn}
            hdConfigured={hdConfigured}
            autoCameraOp={autoCameraOp}
            onAutoCameraHandled={handleAutoCameraHandled}
            onToggleWear={toggleWear}
            onRemoveSlot={removeSlot}
          />
        )}
      </div>

      {virtyNotice ? (
        <p
          className="fixed bottom-24 left-1/2 z-40 max-w-[min(420px,calc(100vw-32px))] -translate-x-1/2 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs font-medium text-ink shadow-lg"
          role="status"
        >
          {virtyNotice}
        </p>
      ) : null}

      <VirtyWidget getContext={virtyContext} />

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
    </main>
  );
}
