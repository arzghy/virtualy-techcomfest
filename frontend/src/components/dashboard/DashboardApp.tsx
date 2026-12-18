"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownAZ,
  ArrowUpZA,
  ChevronDown,
  ChevronRight,
  DoorOpen,
  HelpCircle,
  LocateFixed,
  MapPin,
  Palette,
  PenLine,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings2,
  Star,
  Store,
  X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { loadProducts } from "@/store3d/product-repository";
import {
  detectRegionFromAddress,
  resolveRegionCoordinates,
  storeCitySortKey,
  storeMatchesRegion,
  type IndonesiaRegion,
} from "@/dashboard/indonesia-regions";
import { formatCoordinates, formatDistance, haversineKm, type LngLat } from "@/dashboard/spatial";
import { formatRating, loadStores, consumePendingMapFocus, storeSlug, type PendingMapFocus, type StoreRecord } from "@/dashboard/stores";
import { CreateStoreDrawer } from "./CreateStoreDrawer";
import { AccountMenu } from "./AccountMenu";
import { RegionCombobox } from "./RegionCombobox";
import { ReviewDialog, Stars } from "./ReviewDialog";
import { StoreFacade } from "./StoreFacade";
import { StoreMap, type StoreMapHandle } from "./StoreMap";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { buildDashboardTourSteps, TOUR_STORAGE_KEY } from "./tour-steps";
import { VirtyWidget } from "@/components/virty/VirtyWidget";
import { VirtyFlight } from "@/components/virty/VirtyAvatar";
import { useVirtyActions, type VirtyContext } from "@/virty/virty-api";
import "./dashboard.css";

export interface DashboardUser {
  id: string;
  name: string;
  email: string | null;
}

interface StoreMeta {
  colors: string[];
  productCount: number;
}

type RatingFilter = 0 | 4 | 4.5;
type StoreSort = "default" | "city_asc" | "city_desc" | "rating_desc";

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
  const sidebarId = useId();
  const mapRef = useRef<StoreMapHandle>(null);
  const collapseSidebarRef = useRef<HTMLButtonElement>(null);
  const reopenSidebarRef = useRef<HTMLButtonElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const regionAbortRef = useRef<AbortController | null>(null);
  const pendingFocusRef = useRef<PendingMapFocus | null>(null);
  const focusedOnce = useRef(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Di mobile & tablet, mulai dengan sidebar tertutup agar peta langsung terlihat penuh.
  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }, []);

  // Kunci scroll dokumen saat di peta agar hanya kanvas peta (dan list internal) yang bisa digeser.
  useEffect(() => {
    document.documentElement.classList.add("dashboard-viewport-lock");
    document.body.classList.add("dashboard-viewport-lock");
    return () => {
      document.documentElement.classList.remove("dashboard-viewport-lock");
      document.body.classList.remove("dashboard-viewport-lock");
    };
  }, []);

  const [stores, setStores] = useState<StoreRecord[]>([]);
  // Sebelum daftar pertama tiba, jangan tampilkan "belum ada toko".
  const [storesLoaded, setStoresLoaded] = useState(false);
  const [metaVersion, setMetaVersion] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mapRegion, setMapRegion] = useState<IndonesiaRegion | null>(null);
  const [jumpingRegion, setJumpingRegion] = useState(false);
  const [sheetRegion, setSheetRegion] = useState<IndonesiaRegion | null>(null);
  const [sortBy, setSortBy] = useState<StoreSort>("default");
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [minRating, setMinRating] = useState<RatingFilter>(0);
  const [nearest, setNearest] = useState(false);
  const [userPosition, setUserPosition] = useState<LngLat | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreRecord | null>(null);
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
        })
        .finally(() => {
          if (active) setStoresLoaded(true);
        });
    };
    reload();
    // Toko dan produk bisa berubah di tab toko 3D; muat ulang saat kembali.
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

  const [meta, setMeta] = useState<Map<string, StoreMeta>>(() => new Map());
  useEffect(() => {
    // Produk diambil dari sumber yang sama dengan toko 3D (API bila aktif), agar
    // jumlah produk di kartu toko sesuai isi rak. metaVersion memaksa muat ulang
    // setelah produk berubah di toko 3D.
    let active = true;
    Promise.all(
      stores.map(async (store): Promise<[string, StoreMeta]> => {
        try {
          const products = await loadProducts(store.id);
          return [
            store.id,
            { colors: products.map((product) => product.appearance.primaryColor), productCount: products.length },
          ];
        } catch {
          return [store.id, { colors: [], productCount: 0 }];
        }
      }),
    ).then((entries) => {
      if (active) setMeta(new Map(entries));
    });
    return () => {
      active = false;
    };
  }, [stores, metaVersion]);

  const ownStores = useMemo(() => stores.filter((store) => store.owner_id === user.id), [stores, user.id]);
  const tourSteps = useMemo(() => buildDashboardTourSteps(ownStores.length > 0), [ownStores.length]);
  const tour = useSpotlightTour({
    storageKey: TOUR_STORAGE_KEY,
    steps: tourSteps,
    blocked: creating || editingStore !== null || reviewStore !== null || teleporting !== null || openReview,
    onStepEnter: (step) => {
      if (step.requiresSidebar) {
        if (!sidebarOpen) setSidebarOpen(true);
      } else if (typeof window !== "undefined" && window.innerWidth < 1024 && sidebarOpen) {
        setSidebarOpen(false);
      }
    },
    syncDeps: [sidebarOpen],
  });

  const storeCountsByRegion = useMemo(() => {
    const counts = new Map<string, number>();
    for (const store of stores) {
      const region = detectRegionFromAddress(store.address);
      if (!region) continue;
      counts.set(region.id, (counts.get(region.id) ?? 0) + 1);
    }
    return counts;
  }, [stores]);

  const mapSearchMatches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    if (!term) return [];
    return stores
      .filter((store) => `${store.name} ${store.address}`.toLocaleLowerCase("id-ID").includes(term))
      .slice(0, 8);
  }, [stores, query]);

  const visibleStores = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("id-ID");
    const filtered = stores.filter((store) => {
      if (term && !`${store.name} ${store.address}`.toLocaleLowerCase("id-ID").includes(term)) return false;
      if (minRating > 0 && store.rating_avg < minRating) return false;
      if (sheetRegion && !storeMatchesRegion(store.address, sheetRegion)) return false;
      return true;
    });
    if (nearest && userPosition) {
      return [...filtered].sort(
        (a, b) =>
          haversineKm(userPosition, { lng: a.longitude, lat: a.latitude }) -
          haversineKm(userPosition, { lng: b.longitude, lat: b.latitude }),
      );
    }
    if (sortBy === "rating_desc") {
      return [...filtered].sort(
        (a, b) =>
          b.rating_avg - a.rating_avg ||
          b.rating_count - a.rating_count ||
          a.name.localeCompare(b.name, "id-ID"),
      );
    }
    if (sortBy === "city_asc") {
      return [...filtered].sort(
        (a, b) =>
          storeCitySortKey(a.address).localeCompare(storeCitySortKey(b.address), "id-ID") ||
          a.name.localeCompare(b.name, "id-ID"),
      );
    }
    if (sortBy === "city_desc") {
      return [...filtered].sort(
        (a, b) =>
          storeCitySortKey(b.address).localeCompare(storeCitySortKey(a.address), "id-ID") ||
          a.name.localeCompare(b.name, "id-ID"),
      );
    }
    return filtered;
  }, [stores, query, minRating, sheetRegion, nearest, userPosition, sortBy]);

  const storeGroups = useMemo(() => {
    const groups = new Map<
      string,
      { key: string; label: string; province: string | null; stores: StoreRecord[] }
    >();

    for (const store of visibleStores) {
      const region = detectRegionFromAddress(store.address);
      const label = region ? region.name : storeCitySortKey(store.address) || "Wilayah lainnya";
      const key = region ? region.id : `other:${label.toLocaleLowerCase("id-ID")}`;
      const existing = groups.get(key);
      if (existing) {
        existing.stores.push(store);
      } else {
        groups.set(key, {
          key,
          label,
          province: region?.province ?? null,
          stores: [store],
        });
      }
    }

    const list = Array.from(groups.values());
    if (sortBy === "city_asc") {
      list.sort((a, b) => a.label.localeCompare(b.label, "id-ID"));
    } else if (sortBy === "city_desc") {
      list.sort((a, b) => b.label.localeCompare(a.label, "id-ID"));
    }
    return list;
  }, [visibleStores, sortBy]);

  const selected = stores.find((store) => store.id === selectedId) ?? null;

  const selectStore = useCallback(
    (storeId: string | null, fly = false) => {
      setSelectedId(storeId);
      if (!storeId || !fly) return;
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
      const store = stores.find((item) => item.id === storeId);
      if (store) void mapRef.current?.flyTo({ lng: store.longitude, lat: store.latitude }, { zoom: 16, pitch: 45 });
    },
    [stores],
  );

  // Kembali dari toko 3D atau resi: fokus ke pin toko yang dituju tanpa menyisakan ?toko= di URL.
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.has("toko") || params.has("ulas")) {
        window.history.replaceState(window.history.state, "", "/dashboard");
      }
    }
    if (focusedOnce.current || stores.length === 0) return;

    if (!pendingFocusRef.current) {
      pendingFocusRef.current =
        consumePendingMapFocus() ?? (focusStoreId ? { storeId: focusStoreId, openReview } : null);
    }
    const target = pendingFocusRef.current;
    if (!target) return;

    const matched = stores.find((store) => store.id === target.storeId);
    if (!matched) {
      focusedOnce.current = true;
      pendingFocusRef.current = null;
      return;
    }

    const timer = window.setTimeout(() => {
      focusedOnce.current = true;
      pendingFocusRef.current = null;
      selectStore(matched.id, true);
      if (target.openReview) setReviewStore(matched);
    }, 600);
    return () => window.clearTimeout(timer);
  }, [focusStoreId, openReview, stores, selectStore]);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!searchWrapRef.current?.contains(event.target as Node)) setSearchOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSearchOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [searchOpen]);

  useEffect(() => () => regionAbortRef.current?.abort(), []);

  const handleMapRegionSelect = useCallback((region: IndonesiaRegion | null) => {
    regionAbortRef.current?.abort();
    setMapRegion(region);
    if (!region) {
      setJumpingRegion(false);
      return;
    }
    const controller = new AbortController();
    regionAbortRef.current = controller;
    setJumpingRegion(true);
    void resolveRegionCoordinates(region, controller.signal)
      .then((coord) => {
        if (controller.signal.aborted) return;
        setJumpingRegion(false);
        setSelectedId(null);
        void mapRef.current?.flyTo(coord, { zoom: 12, pitch: 30, offset: 0 });
      })
      .catch(() => {
        if (!controller.signal.aborted) setJumpingRegion(false);
      });
  }, []);

  const handleMapSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!query.trim()) return;
    const first = mapSearchMatches[0];
    if (first) {
      selectStore(first.id, true);
      setSearchOpen(false);
      return;
    }
    setNotice(`Toko "${query.trim()}" tidak ditemukan`);
  };

  const toggleSort = (next: Exclude<StoreSort, "default">) => {
    setNearest(false);
    setSortBy((current) => (current === next ? "default" : next));
  };

  const toggleGroupCollapsed = (groupKey: string) => {
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  };

  const toggleNearest = () => {
    if (nearest) {
      setNearest(false);
      return;
    }
    setSortBy("default");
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

  // Tombol "lokasi saya" di peta (bawah tombol 3D): ambil lokasi perangkat,
  // tampilkan dot pengguna, dan pusatkan peta ke sana tanpa mengubah filter.
  const locateMe = useCallback(async () => {
    if (!("geolocation" in navigator)) {
      setNotice("Browser ini tidak mendukung lokasi perangkat");
      return;
    }
    setLocating(true);
    try {
      const result = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10_000 }),
      );
      const position = { lng: result.coords.longitude, lat: result.coords.latitude };
      setUserPosition(position);
      void mapRef.current?.flyTo(position, { zoom: 15, pitch: 30, offset: 0 });
    } catch {
      setNotice("Lokasi tidak ditemukan. Izinkan akses lokasi di browser, lalu coba lagi");
    } finally {
      setLocating(false);
    }
  }, []);

  const visit = async (store: StoreRecord) => {
    if (teleporting) return;
    setTeleporting(store);
    await mapRef.current?.flyTo({ lng: store.longitude, lat: store.latitude }, { zoom: 18.6, pitch: 72, duration: 1300, offset: 0 });
    router.push(`/simulation/${storeSlug(store.name)}`);
  };

  const manage = (store: StoreRecord) => {
    router.push(`/simulation/${storeSlug(store.name)}?kelola=1`);
  };

  const designStore = (store: StoreRecord) => {
    router.push(`/simulation/${storeSlug(store.name)}?desain=1`);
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
  const closeCreate = useCallback(() => {
    setCreating(false);
    setEditingStore(null);
  }, []);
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
    <article className="w-[min(344px,88vw)] overflow-hidden rounded-xl border border-line bg-canvas text-ink shadow-[0_12px_32px_rgba(29,53,87,0.18)]">
      <div className="aspect-video bg-canvas-soft">
        <StoreImage store={selected} meta={selectedMeta} className="size-full" />
      </div>
      <div className="space-y-3 p-3.5 sm:p-4">
        <div>
          <h3 className="break-words font-display text-lg font-semibold leading-tight tracking-[-0.02em]">{selected.name}</h3>
          <p className="mt-1 break-words text-[13px] leading-5 text-muted">{selected.address}</p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 text-[11px] text-muted tabular-nums">
            <span>{formatCoordinates({ lng: selected.longitude, lat: selected.latitude })}</span>
            {selectedDistance !== null ? <span>{formatDistance(selectedDistance)} dari Anda</span> : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[13px]">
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

        <div className="flex flex-wrap gap-2 pt-1">
          <Button
            className="min-w-[132px] flex-1 gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px]"
            onClick={() => void visit(selected)}
            disabled={Boolean(teleporting)}
          >
            <DoorOpen className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Kunjungi toko</span>
          </Button>
          {selected.owner_id === user.id ? (
            <Button
              variant="secondary"
              className="min-w-[132px] flex-1 gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px]"
              onClick={() => manage(selected)}
            >
              <Settings2 className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <span>Kelola produk</span>
            </Button>
          ) : null}
          {selected.owner_id === user.id ? (
            <>
              <Button
                variant="secondary"
                className="min-w-[132px] flex-1 gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px]"
                onClick={() => setEditingStore(selected)}
              >
                <PenLine className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>Ubah profil</span>
              </Button>
              <Button
                variant="secondary"
                className="min-w-[132px] flex-1 gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px]"
                onClick={() => designStore(selected)}
              >
                <Palette className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>Desain 3D</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </article>
  ) : null;

  const virtyContext = useCallback(
    (): VirtyContext => ({
      active_view: "dashboard",
      user_lat: userPosition?.lat,
      user_lng: userPosition?.lng,
      selected_store_id: selectedId ?? undefined,
      // Filter yang sedang aktif agar Virty tahu apa yang dilihat pengguna.
      filters: {
        query: query || undefined,
        region: (sheetRegion ?? mapRegion)?.fullName || undefined,
        min_rating: minRating > 0 ? minRating : undefined,
        sort_by: nearest ? "nearest" : sortBy,
        nearest,
      },
    }),
    [userPosition, selectedId, query, sheetRegion, mapRegion, minRating, sortBy, nearest],
  );

  // Aksi Virty: fokus ke pin, masuk butik 3D, membuat toko, atau menyetel filter.
  useVirtyActions((action) => {
    if (action.type === "SHOW_STORE_ON_MAP") {
      if (stores.some((store) => store.id === action.storeId)) {
        selectStore(action.storeId, true);
      } else if (action.latitude !== undefined && action.longitude !== undefined) {
        void mapRef.current?.flyTo({ lng: action.longitude, lat: action.latitude }, { zoom: 16, pitch: 45 });
      }
      return true;
    }
    if (action.type === "STORE_CREATED") {
      loadStores()
        .then((next) => {
          setStores(next);
          setMetaVersion((version) => version + 1);
          setSelectedId(action.storeId);
          if (action.latitude !== undefined && action.longitude !== undefined) {
            void mapRef.current?.flyTo({ lng: action.longitude, lat: action.latitude }, { zoom: 16, pitch: 45 });
          }
          setNotice("Toko baru dari Virty sudah tampil di peta");
        })
        .catch(() => setNotice("Toko dibuat, tetapi daftar toko gagal dimuat ulang"));
      return true;
    }
    if (action.type === "APPLY_STORE_FILTERS") {
      if (action.clear) {
        setQuery("");
        setMinRating(0);
        setSortBy("default");
        setNearest(false);
        setSheetRegion(null);
        handleMapRegionSelect(null);
      }
      if (action.region) {
        // Nama wilayah dari Virty ("Bogor", "Kota Bogor") diselesaikan ke
        // kabupaten/kota yang sama dengan pemilih wilayah manual di peta/sidebar.
        const region = detectRegionFromAddress(action.region);
        if (region) {
          setSheetRegion(region);
          handleMapRegionSelect(region);
        } else {
          setNotice(`Wilayah "${action.region}" tidak dikenal. Coba sebut nama kota/kabupaten yang lebih spesifik.`);
        }
      }
      if (action.query !== undefined) setQuery(action.query);
      if (action.minRating !== undefined) {
        setMinRating(action.minRating >= 4.5 ? 4.5 : action.minRating >= 4 ? 4 : 0);
      }
      if (action.nearest) {
        if (!nearest) toggleNearest();
      } else if (action.sortBy) {
        setNearest(false);
        setSortBy(action.sortBy);
      }
      return true;
    }
    if (action.type === "VISIT_STORE") {
      const store = stores.find((item) => item.id === action.storeId);
      if (!store) return false;
      void visit(store);
      return true;
    }
    if (action.type === "LOCATE_ME") {
      void locateMe();
      return true;
    }
    if (action.type === "SET_MAP_VIEW") {
      if (action.latitude !== undefined && action.longitude !== undefined) {
        void mapRef.current?.flyTo(
          { lng: action.longitude, lat: action.latitude },
          { zoom: action.zoom ?? 15, pitch: action.pitch ?? 45, offset: 0 },
        );
      }
      return true;
    }
    if (action.type === "STORE_UPDATED" || action.type === "STORE_DELETED") {
      loadStores()
        .then((next) => {
          setStores(next);
          setMetaVersion((version) => version + 1);
          if (action.type === "STORE_DELETED") {
            setSelectedId((current) => (current === action.storeId ? null : current));
            setNotice(`Toko ${action.storeName ?? "itu"} sudah dinonaktifkan.`);
          } else {
            setNotice("Profil toko diperbarui oleh Virty.");
          }
        })
        .catch(() => setNotice("Toko berubah, tetapi daftar toko gagal dimuat ulang"));
      return true;
    }
    if (action.type === "REFRESH_3D_STORE") setMetaVersion((version) => version + 1);
    return false;
  });

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden overscroll-none bg-canvas">
      <main data-sidebar-open={sidebarOpen} className="dashboard-map-stage relative isolate min-h-0 flex-1 overflow-hidden overscroll-none">
        <div className="absolute inset-0">
          <StoreMap
            ref={mapRef}
            stores={stores}
            selectedId={selectedId}
            theme={resolvedTheme}
            userPosition={userPosition}
            sidebarOpen={sidebarOpen}
            onSelect={(id) => selectStore(id, true)}
            onLocate={locateMe}
            popup={popup}
          />
        </div>

        {sidebarOpen ? (
          <div
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
            className="absolute inset-0 z-[35] bg-navy/35 backdrop-blur-[1px] lg:hidden"
          />
        ) : null}

        <aside
          id={sidebarId}
          data-open={sidebarOpen}
          aria-hidden={!sidebarOpen}
          inert={!sidebarOpen}
          className={cn(
            "dashboard-sidebar absolute inset-y-0 left-0 z-40 flex h-full w-[min(360px,88vw)] min-h-0 flex-col border-r border-line bg-canvas shadow-[12px_0_32px_rgba(29,53,87,0.14)]",
            "lg:z-20 lg:w-[360px]",
          )}
        >
          <div className="dashboard-rail flex h-16 shrink-0 items-center justify-between px-5">
            <Logo wordmark className="text-xl" />
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Panduan dashboard"
                title="Panduan dashboard"
                onClick={tour.restart}
              >
                <HelpCircle className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
              </Button>
              <ThemeToggle />
              <Button
                ref={collapseSidebarRef}
                variant="ghost"
                size="icon"
                aria-label="Tutup sidebar"
                aria-expanded={sidebarOpen}
                aria-controls={sidebarId}
                title="Tutup sidebar"
                onClick={() => {
                  setSidebarOpen(false);
                  window.requestAnimationFrame(() => reopenSidebarRef.current?.focus({ preventScroll: true }));
                }}
              >
                <PanelLeftClose className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
              </Button>
            </div>
          </div>

        <VirtyFlight className="shrink-0" />

        <div data-tour="sidebar-actions" className="shrink-0 space-y-2 px-5 pb-4 pt-4">
          <Button className="w-full rounded-xl" onClick={primaryAction}>
            {ownStores.length === 0 ? (
              <><Plus className="size-4" strokeWidth={1.5} aria-hidden="true" />Buat toko</>
            ) : (
              <><Store className="size-4" strokeWidth={1.5} aria-hidden="true" />Kelola toko saya</>
            )}
          </Button>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleNearest}
              aria-pressed={nearest}
              disabled={locating}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                nearest ? "border-primary bg-[rgba(65,105,225,0.1)] text-primary" : "border-line text-ink hover:border-cornflower",
              )}
            >
              <LocateFixed className="size-3.5" strokeWidth={1.6} aria-hidden="true" />
              {locating ? "Mencari" : "Terdekat"}
            </button>

            <div
              className="inline-flex items-center gap-0.5 rounded-[10px] border border-line bg-canvas-soft/80 p-1 dark:border-white/10 dark:bg-black/25"
              role="group"
              aria-label="Rating minimal"
            >
              {RATING_FILTERS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setMinRating(item.value)}
                  aria-pressed={minRating === item.value}
                  className={cn(
                    "rounded-[6px] px-2.5 py-1 text-xs tabular-nums transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.97]",
                    minRating === item.value
                      ? "bg-canvas font-semibold text-ink shadow-[0_1px_2px_rgba(13,24,41,0.12)] dark:bg-white/15 dark:text-white dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_1px_3px_rgba(0,0,0,0.28)]"
                      : "font-medium text-muted hover:text-ink/80 dark:hover:text-white/80",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <section
          data-tour="store-sheet"
          aria-label="Toko di peta"
          className="dashboard-store-sheet flex min-h-0 flex-1 flex-col"
        >
          <div className="shrink-0 space-y-2.5 px-4 pb-3 pt-4">
            <div className="flex items-baseline justify-between px-1">
              <h2 className="text-sm font-medium">Toko di peta</h2>
              <span className="text-xs text-muted tabular-nums">
                {storesLoaded ? `${visibleStores.length} dari ${stores.length}` : "Memuat"}
              </span>
            </div>

            <RegionCombobox
              variant="sheet"
              value={sheetRegion}
              onChange={setSheetRegion}
              placeholder="Cari kota/kabupaten terdaftar..."
              ariaLabel="Filter toko berdasarkan kabupaten atau kota"
              storeCounts={storeCountsByRegion}
            />

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Urutkan toko">
              <button
                type="button"
                onClick={() => toggleSort("city_asc")}
                aria-pressed={sortBy === "city_asc"}
                title="Urutkan nama kota/kabupaten dari teratas (A-Z)"
                className={cn(
                  "inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                  sortBy === "city_asc"
                    ? "bg-white text-navy shadow-sm"
                    : "bg-white/15 text-white hover:bg-white/25",
                )}
              >
                <ArrowDownAZ className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Kota A-Z</span>
              </button>
              <button
                type="button"
                onClick={() => toggleSort("city_desc")}
                aria-pressed={sortBy === "city_desc"}
                title="Urutkan nama kota/kabupaten dari terbawah (Z-A)"
                className={cn(
                  "inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                  sortBy === "city_desc"
                    ? "bg-white text-navy shadow-sm"
                    : "bg-white/15 text-white hover:bg-white/25",
                )}
              >
                <ArrowUpZA className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Kota Z-A</span>
              </button>
              <button
                type="button"
                onClick={() => toggleSort("rating_desc")}
                aria-pressed={sortBy === "rating_desc"}
                title="Urutkan berdasarkan rating teratas"
                className={cn(
                  "inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                  sortBy === "rating_desc"
                    ? "bg-white text-navy shadow-sm"
                    : "bg-white/15 text-white hover:bg-white/25",
                )}
              >
                <Star className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Rating</span>
              </button>
            </div>
          </div>

          <div className="dashboard-store-sheet__list min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
            {visibleStores.length === 0 ? (
              <p className="px-2 py-6 text-sm text-muted">
                {!storesLoaded
                  ? "Memuat daftar toko"
                  : stores.length === 0
                  ? "Belum ada toko. Buat toko pertama Anda"
                  : sheetRegion
                    ? `Belum ada toko terdaftar di ${sheetRegion.name}`
                    : "Tidak ada toko yang cocok dengan filter ini"}
              </p>
            ) : (
              <div className="space-y-2.5">
                {storeGroups.map((group) => {
                  const collapsed = collapsedGroups.has(group.key);
                  return (
                    <div key={group.key} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => toggleGroupCollapsed(group.key)}
                        aria-expanded={!collapsed}
                        title={group.province ? `${group.label}, ${group.province}` : group.label}
                        className="sticky top-0 z-10 flex w-full items-center justify-between gap-2 rounded-lg bg-canvas px-2 py-1.5 text-left transition-colors hover:bg-canvas-soft"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {collapsed ? (
                            <ChevronRight className="size-3.5 shrink-0 text-white/80" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="size-3.5 shrink-0 text-white/80" aria-hidden="true" />
                          )}
                          <MapPin className="size-3.5 shrink-0 text-white/85" strokeWidth={1.8} aria-hidden="true" />
                          <span className="truncate text-xs font-semibold tracking-tight text-white">
                            {group.label}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                            group.stores.length > 1
                              ? "bg-white text-navy"
                              : "bg-white/15 text-white/95",
                          )}
                        >
                          {group.stores.length} toko
                        </span>
                      </button>

                      {!collapsed ? (
                        <ul className="space-y-0.5 pl-1">
                          {group.stores.map((store) => {
                            const storeMeta = meta.get(store.id);
                            const distance = userPosition
                              ? haversineKm(userPosition, { lng: store.longitude, lat: store.latitude })
                              : null;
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
                                        <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium text-white">
                                          Toko Anda
                                        </span>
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
                                      {storeMeta?.productCount ? <span>{storeMeta.productCount} produk</span> : null}
                                    </span>
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </aside>

        {/* Avatar akun di kanan atas peta (desktop, tablet, dan mobile). */}
        <div data-tour="account-menu-desktop" className="absolute right-2.5 top-3 z-30 sm:right-3 sm:top-4 lg:right-4 lg:top-4">
          <AccountMenu
            name={user.name}
            email={user.email}
            initials={initials}
            signingOut={signingOut}
            onSignOut={() => void signOut()}
            onStartTour={tour.restart}
            variant="floating"
          />
        </div>

        {/* Bar pencarian toko gaya Google Maps + filter kabupaten/kota seluruh Indonesia di atas peta. */}
        <div
          className={cn(
            "pointer-events-none absolute left-2.5 right-[52px] top-3 z-20 flex flex-nowrap items-center gap-1.5 transition-[left] duration-200 sm:left-3 sm:right-16 sm:gap-2 lg:right-20 lg:top-4 lg:gap-2.5",
            sidebarOpen ? "lg:left-[376px]" : "lg:left-4",
          )}
        >
          {!sidebarOpen ? (
            <button
              ref={reopenSidebarRef}
              type="button"
              onClick={() => {
                setSidebarOpen(true);
                window.requestAnimationFrame(() => collapseSidebarRef.current?.focus({ preventScroll: true }));
              }}
              aria-label="Buka sidebar"
              aria-expanded={false}
              aria-controls={sidebarId}
              title="Buka sidebar"
              className="pointer-events-auto grid size-9 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink shadow-[0_6px_22px_rgba(29,53,87,0.16)] transition-colors hover:border-cornflower hover:text-primary sm:size-11"
            >
              <PanelLeftOpen className="size-4 sm:size-[18px]" strokeWidth={1.7} aria-hidden="true" />
            </button>
          ) : null}

          <div
            data-tour="map-search"
            className="pointer-events-none flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 sm:gap-2 lg:max-w-[560px] lg:gap-2.5"
          >
            <div
              ref={searchWrapRef}
              className="pointer-events-auto relative min-w-0 flex-[1.25_1_0%] sm:min-w-[210px] sm:flex-1 lg:max-w-[340px]"
            >
            <form
              onSubmit={handleMapSearchSubmit}
              className="flex h-9 items-center rounded-full border border-line bg-surface pl-3 pr-1 shadow-[0_6px_22px_rgba(29,53,87,0.16)] transition-colors focus-within:border-cornflower sm:h-11 sm:pl-4 sm:pr-1.5"
            >
              <input
                value={query}
                onFocus={() => setSearchOpen(true)}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Cari toko di Virtualy..."
                aria-label="Cari toko di peta"
                className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none sm:text-sm"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setSearchOpen(false);
                  }}
                  aria-label="Hapus pencarian toko"
                  className="grid size-6 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-canvas-soft hover:text-ink sm:size-8"
                >
                  <X className="size-3.5 sm:size-4" aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="submit"
                aria-label="Cari toko"
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-canvas-soft hover:text-primary sm:size-8"
              >
                <Search className="size-4 sm:size-[18px]" strokeWidth={1.9} aria-hidden="true" />
              </button>
            </form>

            {searchOpen && query.trim() ? (
              <ul
                role="listbox"
                aria-label="Hasil pencarian toko"
                className="absolute left-0 top-[calc(100%+8px)] z-40 max-h-64 w-[min(320px,calc(100vw-4.25rem))] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-1.5 text-ink shadow-[0_18px_44px_rgba(9,20,38,0.24)] sm:inset-x-0 sm:w-auto"
              >
                {mapSearchMatches.length === 0 ? (
                  <li className="px-3 py-4 text-center text-xs text-muted">
                    Tidak ada toko yang cocok dengan &ldquo;{query.trim()}&rdquo;
                  </li>
                ) : (
                  mapSearchMatches.map((store) => (
                    <li key={store.id}>
                      <button
                        type="button"
                        onClick={() => {
                          selectStore(store.id, true);
                          setSearchOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-canvas-soft"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{store.name}</span>
                          <span className="block truncate text-xs text-muted">{store.address}</span>
                        </span>
                        <span className="shrink-0 text-xs text-muted tabular-nums">
                          {store.rating_count > 0
                            ? `★ ${store.rating_avg.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
                            : "Baru"}
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
          </div>

          <RegionCombobox
            variant="map"
            value={mapRegion}
            onChange={handleMapRegionSelect}
            placeholder="Kab/Kota Indonesia"
            ariaLabel="Arahkan peta ke kabupaten atau kota di Indonesia"
            loading={jumpingRegion}
            align="right"
            className="pointer-events-auto min-w-0 flex-[0.95_1_0%] max-w-[148px] sm:w-auto sm:max-w-none sm:flex-none sm:shrink-0"
          />
          </div>
        </div>

        {notice ? (
          <div
            role="status"
            className="absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-line bg-canvas px-4 py-2.5 text-sm shadow-[0_8px_24px_rgba(29,53,87,0.12)]"
          >
            {notice}
          </div>
        ) : null}

        <div
          aria-hidden={!teleporting}
          className={cn(
            "teleport-veil pointer-events-none absolute inset-0 z-50 grid place-items-center bg-canvas",
            teleporting ? "is-active" : "",
          )}
        >
          {teleporting ? (
            <div className="text-center">
              <p className="font-display text-3xl font-semibold tracking-[-0.03em]">{teleporting.name}</p>
              <p className="mt-2 text-sm text-muted">Membuka toko 3D</p>
            </div>
          ) : null}
        </div>
      </main>

      <CreateStoreDrawer
        open={creating || editingStore !== null}
        ownerId={user.id}
        theme={resolvedTheme}
        initialPosition={userPosition}
        store={editingStore}
        onClose={closeCreate}
        onCreated={(store) => {
          const wasEditing = editingStore !== null;
          setCreating(false);
          setEditingStore(null);
          setStores((current) =>
            wasEditing
              ? current.map((item) => (item.id === store.id ? store : item))
              : [...current.filter((item) => item.id !== store.id), store],
          );
          setNotice(wasEditing ? `Profil ${store.name} diperbarui` : `${store.name} sudah tampil di peta`);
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
        anchorClassName="bottom-4 right-3 lg:bottom-5 lg:right-4"
      />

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
    </div>
  );
}
