"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DoorOpen, LocateFixed, Plus, Search, Settings2, Store } from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { GARMENT_CATEGORIES, CATEGORY_BY_ID, type GarmentCategoryId } from "@/store3d/catalog";
import { loadStoredProducts } from "@/store3d/storage";
import { formatCoordinates, formatDistance, haversineKm, type LngLat } from "@/dashboard/spatial";
import { formatRating, loadStores, storeSlug, type StoreRecord } from "@/dashboard/stores";
import { CreateStoreDrawer } from "./CreateStoreDrawer";
import { AccountMenu } from "./AccountMenu";
import { ReviewDialog, Stars } from "./ReviewDialog";
import { StoreFacade } from "./StoreFacade";
import { StoreMap, type StoreMapHandle } from "./StoreMap";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import "./dashboard.css";

export interface DashboardUser {
  id: string;
  name: string;
  email: string | null;
}

interface StoreMeta {
  categories: GarmentCategoryId[];
  colors: string[];
  productCount: number;
}

type RatingFilter = 0 | 4 | 4.5;

const RATING_FILTERS: Array<{ value: RatingFilter; label: string }> = [
  { value: 0, label: "Semua" },
  { value: 4, label: "4,0+" },
  { value: 4.5, label: "4,5+" },
];

function StoreImage({ store, meta, className }: { store: StoreRecord; meta?: StoreMeta; className?: string }) {
  if (store.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={store.image_url} alt={`Foto ${store.name}`} className={cn("object-cover", className)} />;
  }
  return <StoreFacade name={store.name} color={store.facade_color} garmentColors={meta?.colors ?? []} className={className} />;
}

export function DashboardApp({
  user,
  focusStoreId,
  openReview = false,
}: {
  user: DashboardUser;
  focusStoreId?: string;
  /** Dari struk kasir: langsung buka form ulasan toko yang baru dibeli. */
  openReview?: boolean;
}) {
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const mapRef = useRef<StoreMapHandle>(null);
  const focusedOnce = useRef(false);

  const [stores, setStores] = useState<StoreRecord[]>([]);
  const [metaVersion, setMetaVersion] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<GarmentCategoryId | "all">("all");
  const [minRating, setMinRating] = useState<RatingFilter>(0);
  const [nearest, setNearest] = useState(false);
  const [userPosition, setUserPosition] = useState<LngLat | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [reviewStore, setReviewStore] = useState<StoreRecord | null>(null);
  const [teleporting, setTeleporting] = useState<StoreRecord | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    const reload = () => {
      loadStores()
        .then((next) => {
          if (active) setStores(next);
        })
        .catch((reason: unknown) => {
          if (active) setNotice(reason instanceof Error ? reason.message : "Daftar toko gagal dimuat");
        });
    };
    reload();
    // Toko dan produk bisa berubah di tab butik; muat ulang saat kembali.
    const refresh = () => {
      reload();
      setMetaVersion((value) => value + 1);
    };
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const meta = useMemo(() => {
    const result = new Map<string, StoreMeta>();
    for (const store of stores) {
      const products = loadStoredProducts(store.id);
      result.set(store.id, {
        categories: Array.from(new Set(products.map((product) => product.category))),
        colors: products.map((product) => product.appearance.primaryColor),
        productCount: products.length,
      });
    }
    return result;
    // metaVersion memaksa hitung ulang setelah produk berubah di butik.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stores, metaVersion]);

  const ownStores = useMemo(() => stores.filter((store) => store.owner_id === user.id), [stores, user.id]);

  const visibleStores = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    const filtered = stores.filter((store) => {
      if (term && !`${store.name} ${store.address}`.toLocaleLowerCase("id-ID").includes(term)) return false;
      if (minRating > 0 && store.rating_avg < minRating) return false;
      if (category !== "all" && !meta.get(store.id)?.categories.includes(category)) return false;
      return true;
    });
    if (nearest && userPosition) {
      return [...filtered].sort(
        (a, b) =>
          haversineKm(userPosition, { lng: a.longitude, lat: a.latitude }) -
          haversineKm(userPosition, { lng: b.longitude, lat: b.latitude }),
      );
    }
    return filtered;
  }, [stores, query, minRating, category, meta, nearest, userPosition]);

  const selected = stores.find((store) => store.id === selectedId) ?? null;

  const selectStore = useCallback(
    (storeId: string | null, fly = false) => {
      setSelectedId(storeId);
      if (!storeId || !fly) return;
      const store = stores.find((item) => item.id === storeId);
      if (store) void mapRef.current?.flyTo({ lng: store.longitude, lat: store.latitude }, { zoom: 16, pitch: 45 });
    },
    [stores],
  );

  // Kembali dari butik: fokus ke pin toko yang tadi dikunjungi.
  useEffect(() => {
    if (focusedOnce.current || !focusStoreId || stores.length === 0) return;
    if (!stores.some((store) => store.id === focusStoreId)) return;
    focusedOnce.current = true;
    const timer = window.setTimeout(() => {
      selectStore(focusStoreId, true);
      if (openReview) setReviewStore(stores.find((store) => store.id === focusStoreId) ?? null);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [focusStoreId, openReview, stores, selectStore]);

  const toggleNearest = () => {
    if (nearest) {
      setNearest(false);
      return;
    }
    if (userPosition) {
      setNearest(true);
      return;
    }
    if (!("geolocation" in navigator)) {
      setNotice("Browser ini tidak mendukung lokasi perangkat");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        const position = { lng: result.coords.longitude, lat: result.coords.latitude };
        setUserPosition(position);
        setNearest(true);
        setLocating(false);
        void mapRef.current?.flyTo(position, { zoom: 13, pitch: 30, offset: 0 });
      },
      () => {
        setLocating(false);
        setNotice("Izin lokasi ditolak. Urutan terdekat butuh lokasi perangkat");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const visit = async (store: StoreRecord) => {
    if (teleporting) return;
    setTeleporting(store);
    await mapRef.current?.flyTo({ lng: store.longitude, lat: store.latitude }, { zoom: 18.6, pitch: 72, duration: 1300, offset: 0 });
    router.push(`/simulation/${storeSlug(store.name)}`);
  };

  const manage = (store: StoreRecord) => {
    router.push(`/simulation/${storeSlug(store.name)}?kelola=1`);
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
      setNotice("Sesi belum dapat ditutup. Coba lagi");
    }
  };

  // Callback stabil: dialog mereset isi form setiap kali referensi onClose berubah.
  const closeCreate = useCallback(() => setCreating(false), []);
  const closeReview = useCallback(() => setReviewStore(null), []);

  const primaryAction = () => {
    if (ownStores.length === 0) {
      setCreating(true);
      return;
    }
    selectStore(ownStores[0].id, true);
  };

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const initials = user.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  const selectedMeta = selected ? meta.get(selected.id) : undefined;
  const selectedDistance =
    selected && userPosition ? haversineKm(userPosition, { lng: selected.longitude, lat: selected.latitude }) : null;

  const popup = selected ? (
    <article className="w-[min(320px,80vw)] overflow-hidden rounded-xl border border-line bg-canvas text-ink shadow-[0_12px_32px_rgba(29,53,87,0.18)]">
      <div className="aspect-video bg-canvas-soft">
        <StoreImage store={selected} meta={selectedMeta} className="size-full" />
      </div>
      <div className="space-y-3 p-4">
        <div>
          <h3 className="font-display text-lg font-semibold leading-tight tracking-[-0.02em]">{selected.name}</h3>
          <p className="mt-1 text-[13px] leading-5 text-muted">{selected.address}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-muted tabular-nums">
            <span>{formatCoordinates({ lng: selected.longitude, lat: selected.latitude })}</span>
            {selectedDistance !== null ? <span>{formatDistance(selectedDistance)} dari Anda</span> : null}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="flex items-center gap-1.5">
            {selected.rating_count > 0 ? <Stars value={selected.rating_avg} /> : null}
            <span className={cn("tabular-nums", selected.rating_count === 0 && "text-muted")}>{formatRating(selected)}</span>
          </span>
          <span className="text-muted tabular-nums">
            {selectedMeta?.productCount ? `${selectedMeta.productCount} produk` : "Rak kosong"}
          </span>
        </div>

        {selected.reviews.length > 0 ? (
          <ul className="space-y-2 border-t border-line pt-3">
            {selected.reviews.slice(0, 1).map((review) => (
              <li key={review.id} className="text-[13px] leading-5">
                <span className="font-medium">{review.author_name}</span>
                <span className="text-muted"> · {review.rating}/5</span>
                {review.comment ? <p className="line-clamp-2 text-muted">{review.comment}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}

        <button
          type="button"
          onClick={() => setReviewStore(selected)}
          className="text-[13px] font-medium text-primary underline-offset-4 hover:underline"
        >
          Lihat dan tulis ulasan
        </button>

        <div className="flex gap-2 pt-1">
          <Button className="flex-1 whitespace-nowrap rounded-lg px-3" onClick={() => void visit(selected)} disabled={Boolean(teleporting)}>
            <DoorOpen className="size-4" strokeWidth={1.5} aria-hidden="true" />
            Kunjungi toko
          </Button>
          {selected.owner_id === user.id ? (
            <Button variant="secondary" className="flex-1 whitespace-nowrap rounded-lg px-3" onClick={() => manage(selected)}>
              <Settings2 className="size-4" strokeWidth={1.5} aria-hidden="true" />
              Kelola produk
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  ) : null;

  const virtyContext = useCallback(
    (): VirtyContext => ({ active_view: "dashboard", user_lat: userPosition?.lat, user_lng: userPosition?.lng }),
    [userPosition],
  );

  // Aksi dari kartu Virty: fokus ke pin atau masuk ke butik 3D.
  useVirtyActions((action) => {
    if (action.type === "SHOW_STORE_ON_MAP") {
      if (stores.some((store) => store.id === action.storeId)) {
        selectStore(action.storeId, true);
      } else {
        void mapRef.current?.flyTo({ lng: action.longitude, lat: action.latitude }, { zoom: 16, pitch: 45 });
      }
      return true;
    }
    if (action.type === "VISIT_STORE") {
      const store = stores.find((item) => item.id === action.storeId);
      if (!store) return false;
      void visit(store);
      return true;
    }
    if (action.type === "REFRESH_3D_STORE") setMetaVersion((version) => version + 1);
    return false;
  });

  return (
    <div className="flex h-dvh flex-col-reverse overflow-hidden bg-canvas lg:grid lg:grid-cols-[360px_1fr]">
      <aside className="flex min-h-0 flex-[1_1_45%] flex-col border-t border-line bg-canvas lg:border-r lg:border-t-0">
        <div className="dashboard-rail hidden h-16 shrink-0 items-center justify-between border-b border-line px-5 lg:flex">
          <Logo wordmark className="text-xl" />
          <ThemeToggle />
        </div>

        <div className="shrink-0 space-y-3 px-5 pb-4 pt-4">
          <Button className="w-full rounded-lg" onClick={primaryAction}>
            {ownStores.length === 0 ? (
              <><Plus className="size-4" strokeWidth={1.5} aria-hidden="true" />Buat toko</>
            ) : (
              <><Store className="size-4" strokeWidth={1.5} aria-hidden="true" />Kelola toko saya</>
            )}
          </Button>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" strokeWidth={1.5} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari toko atau alamat"
              aria-label="Cari toko atau alamat"
              className="w-full rounded-lg border border-line bg-canvas py-2 pl-9 pr-3 text-sm placeholder:text-muted transition-colors focus:border-cornflower focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-[1fr_auto] gap-2">
            <select
              value={category}
              onChange={(event) => setCategory(event.target.value as GarmentCategoryId | "all")}
              aria-label="Filter kategori pakaian"
              className="min-w-0 rounded-lg border border-line bg-canvas px-3 py-2 text-sm transition-colors focus:border-cornflower focus:outline-none"
            >
              <option value="all">Semua kategori</option>
              {GARMENT_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={toggleNearest}
              aria-pressed={nearest}
              disabled={locating}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors disabled:opacity-50",
                nearest ? "border-primary bg-[rgba(65,105,225,0.1)] text-primary" : "border-line text-ink hover:border-cornflower",
              )}
            >
              <LocateFixed className="size-4" strokeWidth={1.5} aria-hidden="true" />
              {locating ? "Mencari" : "Terdekat"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted">Rating minimal</span>
            <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label="Rating minimal">
              {RATING_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setMinRating(item.value)}
                  aria-pressed={minRating === item.value}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs tabular-nums transition-colors",
                    minRating === item.value ? "bg-canvas-soft font-medium text-ink ring-1 ring-line" : "text-muted hover:text-ink",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-baseline justify-between border-t border-line px-5 pb-2 pt-4">
          <h2 className="text-sm font-medium">Toko di peta</h2>
          <span className="text-xs text-muted tabular-nums">
            {visibleStores.length} dari {stores.length}
          </span>
        </div>

        <ul className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {visibleStores.length === 0 ? (
            <li className="px-2 py-6 text-sm text-muted">
              {stores.length === 0 ? "Belum ada toko. Buat toko pertama Anda" : "Tidak ada toko yang cocok dengan filter ini"}
            </li>
          ) : null}
          {visibleStores.map((store) => {
            const storeMeta = meta.get(store.id);
            const distance = userPosition ? haversineKm(userPosition, { lng: store.longitude, lat: store.latitude }) : null;
            const isSelected = store.id === selectedId;
            return (
              <li key={store.id}>
                <button
                  type="button"
                  onClick={() => selectStore(store.id, true)}
                  aria-current={isSelected || undefined}
                  className={cn(
                    "grid w-full grid-cols-[64px_1fr] items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors",
                    isSelected ? "bg-canvas-soft ring-1 ring-line" : "hover:bg-canvas-soft",
                  )}
                >
                  <span className="block aspect-video overflow-hidden rounded-md ring-1 ring-line">
                    <StoreImage store={store} meta={storeMeta} className="size-full" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{store.name}</span>
                      {store.owner_id === user.id ? (
                        <span className="shrink-0 text-[11px] text-primary">Toko Anda</span>
                      ) : null}
                    </span>
                    <span className="block truncate text-xs text-muted">{store.address}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-xs text-muted tabular-nums">
                      <span className={store.rating_count > 0 ? "text-ink" : undefined}>
                        {store.rating_count > 0
                          ? `${store.rating_avg.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} · ${store.rating_count} ulasan`
                          : "Belum ada rating"}
                      </span>
                      {distance !== null ? <span>{formatDistance(distance)}</span> : null}
                      {category !== "all" ? null : storeMeta?.productCount ? <span>{storeMeta.productCount} produk</span> : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <main className="relative min-h-0 flex-[1_1_55%]">
        <div className="dashboard-rail absolute inset-x-0 top-0 z-10 flex h-14 items-center justify-between border-b border-line bg-canvas px-4 lg:hidden">
          <Logo wordmark className="text-xl" />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <AccountMenu
              name={user.name}
              email={user.email}
              initials={initials}
              signingOut={signingOut}
              onSignOut={() => void signOut()}
            />
          </div>
        </div>
        <div className="absolute inset-0 top-14 lg:top-0">
          <StoreMap
            ref={mapRef}
            stores={stores}
            selectedId={selectedId}
            theme={resolvedTheme}
            userPosition={userPosition}
            onSelect={(id) => selectStore(id, true)}
            popup={popup}
          />
        </div>

        {/* Avatar akun di kanan atas peta (desktop); di mobile sudah ada di header. */}
        <div className="absolute right-4 top-4 z-20 hidden lg:block">
          <AccountMenu
            name={user.name}
            email={user.email}
            initials={initials}
            signingOut={signingOut}
            onSignOut={() => void signOut()}
            variant="floating"
          />
        </div>

        {category !== "all" ? (
          <p className="pointer-events-none absolute left-4 top-[72px] z-10 rounded-lg border border-line bg-canvas px-3 py-1.5 text-xs text-muted lg:top-4">
            Pin menampilkan semua toko · daftar disaring ke {CATEGORY_BY_ID[category].label.toLocaleLowerCase("id-ID")}
          </p>
        ) : null}

        {notice ? (
          <div role="status" className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-sm shadow-[0_8px_24px_rgba(29,53,87,0.12)]">
            {notice}
          </div>
        ) : null}

        <div
          aria-hidden={!teleporting}
          className={cn(
            "teleport-veil pointer-events-none absolute inset-0 z-30 grid place-items-center bg-canvas",
            teleporting ? "is-active" : "",
          )}
        >
          {teleporting ? (
            <div className="text-center">
              <p className="font-display text-3xl font-semibold tracking-[-0.03em]">{teleporting.name}</p>
              <p className="mt-2 text-sm text-muted">Membuka butik 3D</p>
            </div>
          ) : null}
        </div>
      </main>

      <CreateStoreDrawer
        open={creating}
        ownerId={user.id}
        theme={resolvedTheme}
        initialPosition={userPosition}
        onClose={closeCreate}
        onCreated={(store) => {
          setCreating(false);
          setStores((current) => [...current.filter((item) => item.id !== store.id), store]);
          setNotice(`${store.name} sudah tampil di peta`);
          window.setTimeout(() => {
            setSelectedId(store.id);
            void mapRef.current?.flyTo({ lng: store.longitude, lat: store.latitude }, { zoom: 16, pitch: 45 });
          }, 50);
        }}
      />

      <ReviewDialog
        store={reviewStore}
        user={user}
        onClose={closeReview}
        onSaved={(updated) => {
          setStores((current) => current.map((store) => (store.id === updated.id ? updated : store)));
          setReviewStore(null);
          setNotice("Ulasan tersimpan, rating toko diperbarui");
        }}
      />

      <VirtyWidget
        getContext={virtyContext}
        canManageProducts={ownStores.length > 0}
        anchorClassName="bottom-4 right-4 lg:bottom-8 lg:right-14"
      />
    </div>
  );
}
