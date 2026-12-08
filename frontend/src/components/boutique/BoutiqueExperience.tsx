"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Armchair, ArrowLeft, Box, DoorOpen, Plus, RefreshCw, ShoppingBasket, Trash2, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { BoutiqueEngine } from "@/store3d/BoutiqueEngine";
import { MAX_PRODUCTS_PER_CATEGORY } from "@/store3d/DisplayRacks";
import {
  CATEGORY_BY_ID,
  GARMENT_CATEGORIES,
  formatRupiah,
  type AssetLoadReport,
  type BoutiqueProduct,
  type GarmentCategoryId,
} from "@/store3d/catalog";
import {
  appendStoredProduct,
  clearStoredSimulation,
  isStoreCleared,
  loadStoredCart,
  loadStoredProducts,
  removeStoredProduct,
  saveStoredCart,
  setStoreCleared,
} from "@/store3d/storage";
import { ProductStudio } from "./ProductStudio";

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
  const [activeView, setActiveView] = useState<"main" | GarmentCategoryId>("main");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setCartItems(loadStoredCart());
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let active = true;
    let engine: BoutiqueEngine | null = null;
    const initialize = async () => {
      try {
        engine = new BoutiqueEngine(viewport, {
          onProductSelected: (product) => {
            if (active) setSelected(product);
          },
          onFittingRoomNearby: (nearby) => {
            if (active) setFittingRoomNearby(nearby);
          },
          onError: (message) => {
            if (active) setError(message);
          },
        });
        engineRef.current = engine;
        setLoadingSamples(true);

        const stored = loadStoredProducts(storeId);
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
    setActiveView("main");
    engine.flyToMain();
    setNotice("Semua produk telah dikosongkan dari rak.");
  }, [loadingSamples]);

  const displayProduct = useCallback(async (product: Omit<BoutiqueProduct, "id" | "isSample">) => {
    const engine = engineRef.current;
    if (!engine) throw new Error("Mesin butik belum siap. Muat ulang halaman lalu coba lagi.");
    const displayed = await engine.addUploadedProduct(product);
    setStoreCleared(false);
    const saved = appendStoredProduct(displayed, storeId);
    const total = engine.getProductCount();
    const categoryLabel = CATEGORY_BY_ID[displayed.category].label;
    setProductCount(total);
    setActiveView(displayed.category);
    setReport((current) => ({ loaded: total, failed: current?.failed ?? [] }));
    setNotice(
      saved.ok
        ? `${displayed.name} telah dipajang di rak ${categoryLabel} dan tersimpan.`
        : `${displayed.name} telah dipajang di rak ${categoryLabel}. ${saved.message}`,
    );
  }, [storeId]);

  const goToMain = useCallback(() => {
    engineRef.current?.flyToMain();
    setActiveView("main");
  }, []);

  const goToCategory = useCallback((category: GarmentCategoryId) => {
    engineRef.current?.flyToCategory(category);
    setActiveView(category);
  }, []);

  const closeStudio = useCallback(() => setStudioOpen(false), []);

  const addToCart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || !selected) return;
    try {
      engine.addProductToCart(selected.id);
      const nextCart = [...cartItems, selected];
      setCartItems(nextCart);
      const saved = saveStoredCart(nextCart);
      setError(saved.ok ? null : saved.message);
      setNotice(`${selected.name} diambil dan ditata rapi di keranjang. Produk pajangan tetap berada di rak.`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [cartItems, selected]);

  const enterFittingRoom = useCallback(() => {
    const saved = saveStoredCart(cartItems);
    if (!saved.ok) {
      setError(saved.message);
      return;
    }
    router.push("/simulation/butik-danau/tryon");
  }, [cartItems, router]);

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

  const ShellTag = embedded ? "div" : "main";

  return (
    <ShellTag className="boutique-shell">
      <div
        ref={viewportRef}
        className="boutique-viewport"
        tabIndex={0}
        role="application"
        aria-label="Butik Virtualy 3D dengan sudut pandang orang pertama. Tarik untuk menoleh, gunakan W A S D untuk berjalan, dan dekati produk hingga 2 meter untuk berinteraksi."
      />

      <header className="boutique-header">
        {store ? (
          <div className="boutique-brand">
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
                title="Kembali ke landing page"
              >
                <ArrowLeft aria-hidden="true" />
                <span className="action-button__label">Kembali</span>
              </button>
            ) : null}
            <Logo />
            <span className="boutique-brand__descriptor">Butik danau · Fase 1</span>
          </div>
        )}
        <div className="boutique-actions">
          <button
            className="action-button cart-toggle"
            type="button"
            onClick={() => setCartOpen((current) => !current)}
            aria-expanded={cartOpen}
            aria-label={`Keranjang belanja, ${cartItems.length} produk`}
          >
            <ShoppingBasket aria-hidden="true" />
            <span className="action-button__label">Keranjang</span>
            <span className="cart-count">{cartItems.length}</span>
          </button>
          {store ? null : (
          <button className="action-button" type="button" onClick={reloadSamples} disabled={loadingSamples}>
            <RefreshCw className={loadingSamples ? "is-spinning" : ""} aria-hidden="true" />
            <span className="action-button__label">{loadingSamples ? "Memuat koleksi" : "Muat contoh"}</span>
          </button>
          )}
          {store ? null : (
          <button
            className="action-button action-button--danger"
            type="button"
            onClick={clearStore}
            disabled={loadingSamples || productCount === 0}
            title="Kosongkan semua produk di rak"
          >
            <Trash2 aria-hidden="true" />
            <span className="action-button__label">Kosongkan toko</span>
          </button>
          )}
          {canEdit ? (
          <button
            className="action-button action-button--primary"
            type="button"
            onClick={() => setStudioOpen(true)}
            disabled={loadingSamples}
            title={`Tambah produk ke rak kategorinya. Maksimal ${MAX_PRODUCTS_PER_CATEGORY} produk per kategori.`}
          >
            <Plus aria-hidden="true" />
            <span className="action-button__label">Tambah produk</span>
          </button>
          ) : null}
          <ThemeToggle />
        </div>
      </header>

      <section className="boutique-status" aria-live="polite">
        {loadingSamples ? (
          <><Box aria-hidden="true" /><span>Memeriksa 10 template pakaian…</span></>
        ) : productCount > 0 ? (
          <><Armchair aria-hidden="true" /><span>{productCount} produk di 10 rak · maksimal {MAX_PRODUCTS_PER_CATEGORY} per kategori</span></>
        ) : (
          <>
            <Armchair aria-hidden="true" />
            <span>{store ? "Toko ini belum memajang produk apa pun" : "Toko kosong · 10 rak kategori siap diisi"}</span>
            {store?.isOwner ? (
              <button type="button" className="status-cta" onClick={() => setStudioOpen(true)}>
                <Plus aria-hidden="true" /> Tambah produk pertama ke rak
              </button>
            ) : null}
          </>
        )}
      </section>

      {cartOpen ? (
        <aside className="cart-panel" aria-label="Isi keranjang belanja">
          <div className="cart-panel__header">
            <div>
              <strong>Keranjang belanja</strong>
              <small>{cartItems.length} produk · pajangan tetap di rak</small>
            </div>
            <button type="button" onClick={() => setCartOpen(false)} aria-label="Tutup keranjang">
              <X aria-hidden="true" />
            </button>
          </div>
          {cartGroups.length === 0 ? (
            <p className="cart-panel__empty">Dekati produk maksimal 2 meter, klik produk, lalu masukkan ke keranjang.</p>
          ) : (
            <ul className="cart-panel__list">
              {cartGroups.map(({ product, quantity }) => (
                <li key={product.id}>
                  <span className="cart-item__swatch" style={{ backgroundColor: product.appearance.primaryColor }} />
                  <span className="cart-item__description">
                    <strong>{product.name}</strong>
                    <small>{CATEGORY_BY_ID[product.category].shortLabel} · {formatRupiah(product.price)}</small>
                  </span>
                  <span className="cart-item__quantity">×{quantity}</span>
                </li>
              ))}
            </ul>
          )}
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
          <button className="product-card__close" type="button" onClick={() => setSelected(null)} aria-label="Tutup detail produk">
            <X aria-hidden="true" />
          </button>
          <p className="product-card__category">Unit {CATEGORY_BY_ID[selected.category].unit} · {CATEGORY_BY_ID[selected.category].label}</p>
          <h2>{selected.name}</h2>
          <p className="product-card__price">{formatRupiah(selected.price)}</p>
          <p className="product-card__meta">{selected.sizes} · stok {selected.stock}</p>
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
            onClick={() => {
              engineRef.current?.removeProduct(selected.id);
              if (!selected.isSample) removeStoredProduct(selected.id, storeId);
              const remainingCount = engineRef.current?.getProductCount() ?? 0;
              setProductCount(remainingCount);
              setReport((current) => (current ? { ...current, loaded: remainingCount } : current));
              setNotice(`${selected.name} dihapus dari rak.`);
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

      <p className="navigation-hint">Tarik untuk menoleh · W A S D untuk berjalan · Shift untuk lebih cepat · interaksi produk maksimal 2 meter</p>

      <nav className="quick-views" aria-label="Navigasi cepat butik">
        <button type="button" className={activeView === "main" ? "is-active" : ""} onClick={goToMain}>Jendela utama</button>
        {GARMENT_CATEGORIES.map((category) => (
          <button
            key={category.id}
            type="button"
            className={activeView === category.id ? "is-active" : ""}
            onClick={() => goToCategory(category.id)}
            title={`Unit ${category.unit}: ${category.label}. Maksimal ${MAX_PRODUCTS_PER_CATEGORY} produk.`}
          >
            {category.shortLabel}
          </button>
        ))}
      </nav>

      <ProductStudio open={studioOpen} onClose={closeStudio} onDisplay={displayProduct} />
    </ShellTag>
  );
}
