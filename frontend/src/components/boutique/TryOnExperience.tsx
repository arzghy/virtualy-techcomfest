"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  Check,
  HelpCircle,
  ImageDown,
  Shirt,
  ShoppingBasket,
  Sparkles,
  SwitchCamera,
  X,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { TRYON_TOUR_KEY, buildTryOnTourSteps } from "@/components/tour/boutique-tour-steps";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { CATEGORY_BY_ID, finalPrice, formatRupiah, type BoutiqueProduct } from "@/store3d/catalog";
import { getStoreBySlug } from "@/dashboard/stores";
import { loadStoredCart, saveStoredCart } from "@/store3d/storage";
import { isRemoteStore, loadProducts } from "@/store3d/product-repository";
import { useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import { SLOT_LABEL, TRY_ON_SLOTS, slotForCategory, type TryOnSlot } from "@/fitting/TryOnEngine";
import { PhotoFittingRoom } from "./PhotoFittingRoom";

type CameraStatus = "idle" | "requesting" | "active" | "error";
type Facing = "user" | "environment";
type FittingMode = "photo" | "camera";
type WornState = Record<TryOnSlot, string | null>;

const EMPTY_WORN: WornState = { top: null, bottom: null, shoes: null };

/** Referensi visual produk untuk Foto HD: foto penjual bila ada, else swatch warna. */
function garmentReference(product: BoutiqueProduct): string | null {
  if (product.appearance.patternTexture) return product.appearance.patternTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = product.appearance.primaryColor;
  context.fillRect(0, 0, 256, 256);
  return canvas.toDataURL("image/png");
}

export function TryOnExperience({
  storeName,
  storeSlug,
  storeId,
}: {
  storeName: string;
  storeSlug: string;
  storeId?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestRef = useRef(0);
  const wornRef = useRef<WornState>(EMPTY_WORN);
  const hdRequestRef = useRef(0);
  const router = useRouter();

  const [cartItems, setCartItems] = useState<BoutiqueProduct[]>([]);
  const [worn, setWorn] = useState<WornState>(EMPTY_WORN);
  const [virtyNotice, setVirtyNotice] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [hdConfigured, setHdConfigured] = useState<boolean | null>(null);
  const [hdBusy, setHdBusy] = useState(false);
  const [hdError, setHdError] = useState<string | null>(null);
  const [hdResult, setHdResult] = useState<string | null>(null);
  // Nama toko tersimpan di localStorage browser, jadi baru bisa dibaca setelah mount.
  const [visit, setVisit] = useState({ name: storeName, href: "/simulation" });
  // Keranjang disimpan per ID toko; ID diturunkan dari slug agar URL tetap bersih.
  const [cartScope, setCartScope] = useState<string | undefined>(storeId);
  const [mode, setMode] = useState<FittingMode>("photo");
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
        // Tanpa data toko, ruang ganti tetap memakai nama dari URL.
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
    return () => {
      cameraRequestRef.current += 1;
      hdRequestRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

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

  useEffect(() => {
    wornRef.current = worn;
  }, [worn]);

  // Virty bisa membuka ruang coba dengan ?wear=<productId>: langsung pakai produknya.
  const wearApplied = useRef(false);
  useEffect(() => {
    if (wearApplied.current || cartItems.length === 0) return;
    const wear = new URLSearchParams(window.location.search).get("wear");
    if (!wear) return;
    const product = cartItems.find((item) => item.id === wear);
    if (!product) return;
    wearApplied.current = true;
    setMode("camera");
    setWorn((current) => ({ ...current, [slotForCategory(product.category)]: product.id }));
  }, [cartItems]);

  // Virty hadir di ruang coba: lepas pakaian, ganti pakaian, kembali ke toko.
  // Keranjang dan pakaian yang sedang dipakai ikut dilaporkan agar Virty tahu
  // konteksnya (mis. "lepas jaketnya" tanpa perlu menyebut nama produk).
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

  useVirtyActions((action) => {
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
      router.push(visit.href);
      return true;
    }
    if (action.type === "TRY_ON") {
      setMode("camera");
      if (!action.productId) return true; // sudah di ruang coba
      const productId = action.productId;
      const wear = (items: BoutiqueProduct[]) => {
        const product = items.find((item) => item.id === productId);
        if (!product) {
          setVirtyNotice("Produk itu tidak ada di keranjang toko ini.");
          return;
        }
        setWorn((current) => ({ ...current, [slotForCategory(product.category)]: product.id }));
      };
      if (cartItems.some((item) => item.id === productId)) {
        wear(cartItems);
        return true;
      }
      void loadProducts(cartScope)
        .then((items) => {
          const product = items.find((item) => item.id === productId);
          if (!product || product.stock <= 0) {
            wear(cartItems);
            return;
          }
          const nextCart = [...cartItems, product];
          if (saveStoredCart(nextCart, cartScope).ok) setCartItems(nextCart);
          wear(nextCart);
        })
        .catch(() => wear(cartItems));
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
      // Lepas pakaian bila produknya hilang dari keranjang.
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
      setMode("camera");
      if (action.cameraOp === "off") stopCamera();
      else if (action.cameraOp === "flip") flipCamera();
      else void startCamera(facing);
      return true;
    }
    if (action.type === "TAKE_HD_PHOTO") {
      // Tetap lewat takeHdPhoto: ada konfirmasi biaya sebelum foto dikirim.
      void takeHdPhoto();
      return true;
    }
    if (action.type === "DOWNLOAD_PHOTO") {
      if (hdResult) downloadHdResult();
      else takeSnapshot();
      return true;
    }
    return false;
  });

  /** Jepret frame kamera mentah (di-mirror untuk kamera depan) sebagai data URL. */
  const capturePersonFrame = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    if (facing === "user") {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(video, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.92);
  }, [facing]);

  const takeHdPhoto = useCallback(async () => {
    if (cameraStatus !== "active" || hdBusy) return;
    const products = TRY_ON_SLOTS.flatMap((slot) => {
      const product = cartItems.find((item) => item.id === wornRef.current[slot]);
      return product ? [product] : [];
    });
    if (products.length === 0) {
      setHdError("Pakai minimal satu pakaian dari keranjang dulu sebelum memotret.");
      return;
    }
    const personImage = capturePersonFrame();
    if (!personImage) {
      setHdError("Frame kamera belum siap. Tunggu sebentar lalu coba lagi.");
      return;
    }
    const ok = window.confirm(
      "Foto HD mengirim 1 frame kamera Anda + foto produk ke OpenAI untuk diproses AI generatif.\n" +
        "Berbeda dengan mode gratis, foto ini keluar dari perangkat Anda dan berbiaya per gambar.\n\n" +
        "Lanjutkan?",
    );
    if (!ok) return;

    const requestId = ++hdRequestRef.current;
    setHdBusy(true);
    setHdError(null);
    try {
      const res = await fetch("/api/tryon-photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personImage,
          garments: products.map((product) => ({
            name: product.name,
            description:
              `${SLOT_LABEL[slotForCategory(product.category)]} — ${CATEGORY_BY_ID[product.category].label}, ` +
              `warna utama ${product.appearance.primaryColor}, warna sekunder ${product.appearance.secondaryColor}, ` +
              `ukuran ${product.sizes}`,
            image: garmentReference(product),
          })),
        }),
      });
      const body = (await res.json().catch(() => null)) as { image?: string; message?: string } | null;
      if (requestId !== hdRequestRef.current) return;
      if (!res.ok || !body?.image) {
        throw new Error(body?.message ?? "Foto HD gagal diproses. Coba lagi.");
      }
      setHdResult(body.image);
    } catch (reason: unknown) {
      if (requestId !== hdRequestRef.current) return;
      setHdError(reason instanceof Error ? reason.message : "Foto HD gagal diproses. Coba lagi.");
    } finally {
      if (requestId === hdRequestRef.current) setHdBusy(false);
    }
  }, [cameraStatus, hdBusy, cartItems, capturePersonFrame]);

  const downloadHdResult = useCallback(() => {
    if (!hdResult) return;
    const link = document.createElement("a");
    link.href = hdResult;
    link.download = `tryon-hd-${storeName}-${Date.now()}.png`;
    link.click();
  }, [hdResult, storeName]);

  const stopCamera = useCallback(() => {
    cameraRequestRef.current += 1;
    hdRequestRef.current += 1;
    setHdBusy(false);
    setHdResult(null);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraStatus("idle");
  }, []);

  const startCamera = useCallback(
    async (facingMode: Facing) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus("error");
        setCameraError("Browser ini tidak mendukung akses kamera. Gunakan browser modern melalui HTTPS atau localhost.");
        return;
      }

      const requestId = ++cameraRequestRef.current;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraStatus("requesting");
      setCameraError(null);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (requestId !== cameraRequestRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) throw new Error("Layar kamera belum siap.");
        video.srcObject = stream;
        await video.play();
        if (requestId !== cameraRequestRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        setCameraStatus("active");
      } catch (reason: unknown) {
        if (requestId !== cameraRequestRef.current) return;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (videoRef.current) videoRef.current.srcObject = null;
        setCameraStatus("error");
        setCameraError(
          reason instanceof DOMException && reason.name === "NotAllowedError"
            ? "Izin kamera ditolak. Izinkan kamera melalui pengaturan situs browser, lalu coba lagi."
            : reason instanceof Error
              ? reason.message
              : "Kamera tidak dapat dinyalakan. Periksa izin dan perangkat kamera Anda.",
        );
      }
    },
    [],
  );

  const flipCamera = useCallback(() => {
    const next: Facing = facing === "user" ? "environment" : "user";
    setFacing(next);
    setHdResult(null);
    if (cameraStatus === "active" || cameraStatus === "requesting") {
      void startCamera(next);
    }
  }, [facing, cameraStatus, startCamera]);

  const toggleWear = useCallback((product: BoutiqueProduct) => {
    const slot = slotForCategory(product.category);
    setWorn((current) => ({
      ...current,
      [slot]: current[slot] === product.id ? null : product.id,
    }));
  }, []);

  const takeSnapshot = useCallback(() => {
    const url = capturePersonFrame();
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = `tryon-${storeName}-${Date.now()}.png`;
    link.click();
  }, [storeName, capturePersonFrame]);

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

  const switchMode = (next: FittingMode) => {
    if (next === mode) return;
    if (next === "photo") stopCamera();
    setMode(next);
  };

  const wornProducts = TRY_ON_SLOTS.flatMap((slot) => {
    const product = cartGroups.find(({ product: item }) => item.id === worn[slot])?.product;
    return product ? [{ slot, product }] : [];
  });

  return (
    <main className="tryon-shell">
      <header className="tryon-header">
        <div className="tryon-heading">
          <Link className="tryon-back" href={visit.href} aria-label="Kembali ke simulasi toko">
            <ArrowLeft aria-hidden="true" />
          </Link>
          <div>
            <p>{visit.name}</p>
            <h1>Ruang coba</h1>
          </div>
        </div>
        <div className="tryon-header__actions">
          <div data-tour="tryon-mode" className="tryon-mode" role="tablist" aria-label="Cara mencoba pakaian">
            {(["photo", "camera"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={mode === option}
                className={mode === option ? "is-active" : ""}
                onClick={() => switchMode(option)}
              >
                {option === "photo" ? "Foto" : "Kamera"}
              </button>
            ))}
          </div>
          <span className="tryon-header__cart" aria-label={`${cartItems.length} barang di keranjang`}>
            <ShoppingBasket aria-hidden="true" />
            {cartItems.length}
          </span>
          <button
            type="button"
            onClick={tour.restart}
            aria-label="Panduan ruang coba"
            title="Panduan ruang coba"
            className="grid size-9 place-items-center rounded-lg border border-transparent text-ink transition-colors hover:bg-canvas-soft"
          >
            <HelpCircle className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
          </button>
          <ThemeToggle />
        </div>
      </header>

      {mode === "photo" ? (
        <PhotoFittingRoom
          products={storeProducts}
          productError={productError}
          configured={hdConfigured}
          storeName={visit.name}
          onAddToCart={addOutfitToCart}
        />
      ) : null}

      <div className="tryon-layout" hidden={mode !== "camera"}>
        <aside data-tour={mode === "camera" ? "tryon-picker" : undefined} className="tryon-cart" aria-label="Daftar produk di keranjang">
          <div className="tryon-cart__header">
            <div>
              <p>Keranjang Anda</p>
              <h2>Pilih pakaian</h2>
            </div>
            <span><ShoppingBasket aria-hidden="true" />{cartItems.length}</span>
          </div>

          {cartGroups.length === 0 ? (
            <div className="tryon-cart__empty">
              <ShoppingBasket aria-hidden="true" />
              <h3>Keranjang masih kosong</h3>
              <p>Kembali ke toko dan masukkan pakaian ke keranjang sebelum mencobanya.</p>
              <Link href={visit.href}>Ambil pakaian di toko</Link>
            </div>
          ) : (
            <>
              <p className="tryon-cart__tip">
                Klik untuk memakai/melepas. Bisa dipakai bersamaan: 1 atasan + 1 bawahan + 1 sepatu.
              </p>
              <ul className="tryon-cart__list">
                {cartGroups.map(({ product, quantity }) => {
                  const slot = slotForCategory(product.category);
                  const isWorn = worn[slot] === product.id;
                  return (
                    <li key={product.id}>
                      <button
                        type="button"
                        className={isWorn ? "is-selected" : ""}
                        onClick={() => toggleWear(product)}
                        aria-pressed={isWorn}
                      >
                        <span className="tryon-product__swatch" style={{ backgroundColor: product.appearance.primaryColor }}>
                          <Shirt aria-hidden="true" />
                        </span>
                        <span className="tryon-product__description">
                          <strong>{product.name}</strong>
                          <small>{SLOT_LABEL[slot]} · {CATEGORY_BY_ID[product.category].shortLabel} · {product.sizes}</small>
                          <span>{formatRupiah(finalPrice(product))}</span>
                        </span>
                        <span className="tryon-product__quantity">×{quantity}</span>
                        <span className={`tryon-product__wear${isWorn ? " is-worn" : ""}`}>
                          {isWorn ? <><Check aria-hidden="true" /> Dipakai</> : "Coba"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </aside>

        <section data-tour={mode === "camera" ? "tryon-stage" : undefined} className="tryon-camera" aria-label="Layar kamera ruang coba">
          <div className="tryon-camera__header">
            <div>
              <p>Pratinjau langsung</p>
              <h2>Cermin ruang coba</h2>
            </div>
            <span className={`tryon-camera__status is-${cameraStatus}`}>
              {hdBusy
                ? "Memproses Foto HD…"
                : cameraStatus === "active"
                  ? "Kamera aktif"
                  : "Kamera nonaktif"}
            </span>
          </div>

          <div className="tryon-camera__screen">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={facing === "environment" ? "is-rear" : ""}
              aria-label="Pratinjau kamera Anda"
            />
            {cameraStatus === "active" && wornProducts.length > 0 ? (
              <div className="tryon-camera__worn">
                {wornProducts.map(({ slot, product }) => (
                  <span key={slot} className="tryon-camera__worn-chip">
                    <i style={{ backgroundColor: product.appearance.primaryColor }} />
                    {product.name}
                  </span>
                ))}
              </div>
            ) : null}

            {hdBusy ? (
              <p className="tryon-camera__tracker">Memproses Foto HD di OpenAI… bisa memakan 10–30 detik.</p>
            ) : null}

            {hdResult ? (
              <div className="tryon-camera__result">
                {/* Hasil OpenAI sudah berorientasi final — jangan di-mirror lagi. */}
                <img src={hdResult} alt="Hasil try-on Foto HD" />
                <div className="tryon-camera__result-actions">
                  <button type="button" className="tryon-camera__button" onClick={downloadHdResult}>
                    <ImageDown aria-hidden="true" /> Unduh PNG
                  </button>
                  <button
                    type="button"
                    className="tryon-camera__button is-secondary"
                    onClick={() => setHdResult(null)}
                  >
                    <X aria-hidden="true" /> Kembali ke cermin
                  </button>
                </div>
              </div>
            ) : null}

            {cameraStatus !== "active" ? (
              <div className="tryon-camera__placeholder">
                {cameraStatus === "error" ? <CameraOff aria-hidden="true" /> : <Camera aria-hidden="true" />}
                <h3>{cameraStatus === "requesting" ? "Meminta izin kamera…" : "Nyalakan cermin Anda"}</h3>
                <p>
                  Posisikan diri di tengah bingkai, pilih pakaian di keranjang, lalu klik
                  Foto HD untuk melihat hasil try-on realistis. Kamera diproses 100% di
                  perangkat Anda — video tidak pernah direkam atau dikirim ke server.
                </p>
              </div>
            ) : null}
          </div>

          {cameraError ? <p className="tryon-camera__error" role="alert">{cameraError}</p> : null}
          {hdError ? <p className="tryon-camera__error" role="alert">{hdError}</p> : null}

          <div className="tryon-camera__footer">
            <p>
              {hdConfigured === false
                ? "Kamera hanya aktif setelah izin Anda. Video tidak direkam atau dikirim. Foto HD tersedia setelah OPENAI_API_KEY dipasang di server."
                : "Pratinjau diproses 100% di perangkat Anda. Hanya saat klik Foto HD, satu frame kamera + foto produk dikirim ke OpenAI (berbiaya per gambar)."}
            </p>
            <div className="tryon-camera__actions">
              {hdConfigured ? (
                <button
                  type="button"
                  className="tryon-camera__button is-hd"
                  onClick={() => void takeHdPhoto()}
                  disabled={cameraStatus !== "active" || hdBusy || wornProducts.length === 0}
                  title="Foto try-on realistis via OpenAI — satu frame dikirim ke server, berbiaya per gambar"
                >
                  <Sparkles aria-hidden="true" /> {hdBusy ? "Memproses…" : "Foto HD"}
                </button>
              ) : null}
              <button
                type="button"
                className="tryon-camera__button is-secondary"
                onClick={takeSnapshot}
                disabled={cameraStatus !== "active"}
              >
                <ImageDown aria-hidden="true" /> Simpan foto
              </button>
              <button
                type="button"
                className="tryon-camera__button is-secondary"
                onClick={flipCamera}
                disabled={cameraStatus !== "active"}
              >
                <SwitchCamera aria-hidden="true" /> Ganti kamera
              </button>
              {cameraStatus === "active" ? (
                <button type="button" className="tryon-camera__button is-stop" onClick={stopCamera}>
                  <CameraOff aria-hidden="true" /> Matikan kamera
                </button>
              ) : (
                <button
                  type="button"
                  className="tryon-camera__button"
                  onClick={() => void startCamera(facing)}
                  disabled={cameraStatus === "requesting"}
                >
                  <Camera aria-hidden="true" />
                  {cameraStatus === "requesting" ? "Menunggu izin…" : cameraStatus === "error" ? "Coba lagi" : "Nyalakan kamera"}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {virtyNotice ? (
        <p className="tryon-virty-notice" role="status">{virtyNotice}</p>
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