"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, ArrowLeft, DoorOpen, MapPin, Plus, RefreshCw, ShoppingBasket, Trash2, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { storeSlug } from "@/dashboard/stores";
import { BoutiqueEngine } from "@/store3d/BoutiqueEngine";
import { MAX_PRODUCTS_PER_CATEGORY } from "@/store3d/DisplayRacks";
import {
  CATEGORY_BY_ID,
  finalPrice,
  formatRupiah,
  type AssetLoadReport,
  type BoutiqueProduct,
  type GarmentCategoryId,
} from "@/store3d/catalog";
import {
  clearStoredSimulation,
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
import { checkoutCart, isPaymentEnabled, openSnap } from "@/payment/orders";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import { ProductStudio } from "./ProductStudio";
import { TouchJoystick } from "./TouchJoystick";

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
}

type BoutiqueExperienceProps = {
  embedded?: boolean;
  onExit?: () => void;
  onReady?: () => void;
  /** Toko dari peta dashboard. Tanpa toko, halaman berjalan sebagai simulasi contoh. */
  store?: BoutiqueStoreContext;
  openStudioOnReady?: boolean;
};

export function BoutiqueExperience({
  embedded = false,
  onExit,
  onReady,
  store,
  openStudioOnReady = false,
}: BoutiqueExperienceProps = {}) {
  const router = useRouter();
  const storeId = store?.id;
  const canEdit = !store || store.isOwner;
  const viewportRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<BoutiqueEngine | null>(null);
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
  const [cartOpen, setCartOpen] = useState(false);
  const [fittingRoomNearby, setFittingRoomNearby] = useState(false);
  const [lookLocked, setLookLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCartItems(loadStoredCart(storeId));
  }, [storeId]);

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

  useEffect(() => {
    engineRef.current?.setOverlayOpen(selected !== null || cartOpen || studioOpen);
  }, [selected, cartOpen, studioOpen]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let active = true;
    let engine: BoutiqueEngine | null = null;
    const initialize = async () => {
      try {
        engine = new BoutiqueEngine(viewport, {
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
          onLookModeChange: (locked) => {
            if (active) setLookLocked(locked);
          },
          onError: (message) => {
            if (active) setError(message);
          },
        });
        engineRef.current = engine;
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
  }, [storeId]);

  useEffect(() => {
    if (openStudioOnReady && canEdit && !loadingSamples) setStudioOpen(true);
  }, [openStudioOnReady, canEdit, loadingSamples]);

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
    engine.flyToMain();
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
      engine.flyToCategory(displayed.category);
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
    engineRef.current?.flyToCategory(category);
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
    if (!lookLocked && !cartOpen) return;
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
  }, [lookLocked, cartOpen, closeCart]);

  const addToCart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selected) return;
    try {
      engine.addProductToCart(selected.id);
      const nextCart = [...cartItems, selected];
      setCartItems(nextCart);
      const saved = saveStoredCart(nextCart, storeId);
      setError(saved.ok ? null : saved.message);
      setNotice(`${selected.name} telah ditambahkan ke keranjang.`);
      closeProductCard();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [cartItems, selected, closeProductCard, storeId]);

  const removeFromCart = useCallback((productId: string) => {
    const nextCart = cartItems.filter((item) => item.id !== productId);
    if (nextCart.length === cartItems.length) return;
    setCartItems(nextCart);
    const saved = saveStoredCart(nextCart, storeId);
    setError(saved.ok ? null : saved.message);
    engineRef.current?.syncCart(nextCart);
    setNotice("Produk dihapus dari keranjang.");
  }, [cartItems, storeId]);

  const enterFittingRoom = useCallback(() => {
    const saved = saveStoredCart(cartItems, storeId);
    if (!saved.ok) {
      setError(saved.message);
      return;
    }
    router.push(`/simulation/${store ? storeSlug(store.name) : "butik-danau"}/tryon`);
  }, [cartItems, router, store, storeId]);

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

  const cartTotal = cartGroups.reduce((sum, group) => sum + finalPrice(group.product) * group.quantity, 0);
  const [paying, setPaying] = useState(false);
  const payBlockedReason = !store
    ? "Simulasi contoh tidak dapat dibayar. Kunjungi toko dari peta untuk berbelanja."
    : store.isOwner
      ? "Ini toko Anda sendiri, jadi tidak dapat dibeli."
      : !isPaymentEnabled() || !isRemoteStore(storeId)
        ? "Pembayaran online belum diaktifkan di server ini."
        : null;

  const payAtCashier = useCallback(async () => {
    if (payBlockedReason || !storeId || cartGroups.length === 0) return;
    setPaying(true);
    setError(null);
    try {
      const order = await checkoutCart(
        storeId,
        cartGroups.map(({ product, quantity }) => ({ productId: product.id, quantity, color: product.colorName })),
      );
      if (!order.snap_token) throw new Error("Token pembayaran tidak diterima dari server.");
      const result = await openSnap(order.snap_token);
      if (result === "closed") {
        setNotice(`Pesanan ${order.code} tersimpan. Lanjutkan pembayaran kapan saja dari menu Pesanan & Voucher.`);
        return;
      }
      if (result === "success" || result === "pending") {
        // Barang sudah tercatat di pesanan, jadi keranjang dikosongkan.
        setCartItems([]);
        saveStoredCart([], storeId);
        engineRef.current?.syncCart([]);
      }
      router.push(`/pesanan/${encodeURIComponent(order.code)}`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setPaying(false);
    }
  }, [cartGroups, payBlockedReason, router, storeId]);

  const moveWithStick = useCallback((x: number, y: number) => {
    engineRef.current?.setMoveInput(x, y);
  }, []);

  const virtyContext = useCallback(
    (): VirtyContext => ({ active_view: "store", active_store_id: isRemoteStore(storeId) ? storeId : undefined }),
    [storeId],
  );

  // Virty mengubah produk toko ini: muat ulang rak tanpa reload halaman.
  useVirtyActions((action) => {
    const engine = engineRef.current;
    if (!engine || !storeId || action.storeId !== storeId) return false;
    if (action.type === "REFRESH_3D_STORE") {
      void (async () => {
        try {
          const fresh = await loadProducts(storeId);
          engine.clearProducts();
          await engine.restoreUploadedProducts(fresh);
          if (engineRef.current !== engine) return;
          setProductCount(engine.getProductCount());
          setSelected(null);
          if (action.focusCategory) engine.flyToCategory(action.focusCategory);
        } catch (reason: unknown) {
          setError(`Rak belum bisa diperbarui. ${reason instanceof Error ? reason.message : String(reason)}`);
        }
      })();
      return true;
    }
    if (action.type === "FOCUS_PRODUCT") {
      engine.flyToCategory(action.category);
      return true;
    }
    return action.type === "VISIT_STORE";
  });

  const ShellTag = embedded ? "div" : "main";

  return (
    <ShellTag className="boutique-shell">
      <div
        ref={viewportRef}
        className="boutique-viewport"
        tabIndex={0}
        role="application"
        aria-label="Butik Virtualy 3D dengan sudut pandang orang pertama. Mode FPS aktif secara default: gerakkan mouse untuk menoleh, W A S D untuk berjalan, klik produk untuk membuka detail, dan Esc untuk melepas kursor. Di layar sentuh, geser layar untuk menoleh dan pakai joystick kiri bawah untuk berjalan."
      />

      <header className="boutique-header">
        {store ? (
          <div className="boutique-brand boutique-brand--store">
            <Link href={`/dashboard?toko=${encodeURIComponent(store.id)}`} className="boutique-back" aria-label="Kembali ke peta dashboard">
              <ArrowLeft aria-hidden="true" />
              <span className="action-button__label">Peta</span>
            </Link>
            <span className="boutique-storefront">
              <strong>{store.name}</strong>
              <small>{store.ratingLabel}</small>
            </span>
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
          {store ? null : (
            <span className="boutique-store">
              <MapPin aria-hidden="true" />
              <span>Butik Danau</span>
            </span>
          )}
          <button
            className="action-button cart-toggle"
            type="button"
            onClick={() => (cartOpen ? closeCart() : setCartOpen(true))}
            aria-expanded={cartOpen}
            aria-label={`Keranjang belanja, ${cartItems.length} produk`}
            data-tooltip="Keranjang"
          >
            <ShoppingBasket aria-hidden="true" />
            {cartItems.length > 0 ? <span className="cart-count">{cartItems.length}</span> : null}
          </button>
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
          <ThemeToggle />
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
          {cartGroups.length === 0 ? (
            <p className="cart-panel__empty">Dekati produk maksimal 2 meter, klik produk, lalu masukkan ke keranjang.</p>
          ) : (
            <ul className="cart-panel__list">
              {cartGroups.map(({ product, quantity }) => (
                <li key={product.id}>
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
                        <dd>{product.sizes || "—"}</dd>
                      </div>
                      <div>
                        <dt>Harga</dt>
                        <dd>{formatRupiah(finalPrice(product))}</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="cart-item__side">
                    <span className="cart-item__quantity">×{quantity}</span>
                    <button
                      className="cart-item__remove"
                      type="button"
                      onClick={() => removeFromCart(product.id)}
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
          {cartGroups.length > 0 ? (
            <footer className="cart-panel__checkout">
              <div className="cart-panel__total">
                <span>Total</span>
                <strong>{formatRupiah(cartTotal)}</strong>
              </div>
              <button
                className="primary-button"
                type="button"
                onClick={() => void payAtCashier()}
                disabled={paying || Boolean(payBlockedReason)}
              >
                {paying ? "Menyiapkan pembayaran…" : "Bayar di kasir"}
              </button>
              {payBlockedReason ? <small>{payBlockedReason}</small> : <small>QRIS, VA bank, e-wallet, dan kartu lewat Midtrans.</small>}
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
          <p className="product-card__meta">{selected.colorName ? `${selected.colorName} · ` : ""}{selected.sizes} · stok {selected.stock}</p>
          <div className="product-card__swatches" aria-label="Warna produk">
            <span style={{ backgroundColor: selected.appearance.primaryColor }} title={selected.appearance.primaryColor} />
            <span style={{ backgroundColor: selected.appearance.secondaryColor }} title={selected.appearance.secondaryColor} />
            <small>{selected.appearance.textureMode === "plain" ? "Kain polos" : selected.appearance.textureMode === "pattern" ? "Motif berulang" : "Sablon depan"}</small>
          </div>
          <button className="primary-button cart-add-button" type="button" onClick={addToCart}>
            <ShoppingBasket aria-hidden="true" /> Masukkan keranjang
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

      {fittingRoomNearby ? (
        <button className="fitting-room-action" type="button" onClick={enterFittingRoom}>
          <DoorOpen aria-hidden="true" />
          <span>
            <strong>Masuk ruang coba</strong>
            <small>Coba {cartItems.length} produk dari keranjang</small>
          </span>
        </button>
      ) : null}

      <TouchJoystick
        hidden={Boolean(selected) || cartOpen || studioOpen || loadingSamples}
        onMove={moveWithStick}
      />

      <aside className="control-guide" aria-label="Panduan kontrol butik">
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

      {store && !embedded ? (
        <VirtyWidget
          getContext={virtyContext}
          canManageProducts={store.isOwner && isRemoteStore(storeId)}
          anchorClassName="bottom-20 right-4"
        />
      ) : null}
    </ShellTag>
  );
}
