"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import type { Map as MapLibreMap, Marker, Popup } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { StoreRecord } from "@/dashboard/stores";
import type { LngLat } from "@/dashboard/spatial";

export const BANDUNG_CENTER: LngLat = { lng: 107.6098, lat: -6.9147 };

/**
 * Basemap vector OpenFreeMap. Style Mapbox `light-v11`/`dark-v11` sengaja
 * didesain monokrom (abu-abu netral), jadi bukan dipakai di sini: peta butuh
 * warna untuk membedakan air, taman, dan jalan.
 */
const MAP_STYLE_URL = {
  light: "https://tiles.openfreemap.org/styles/bright",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

export function mapStyle(theme: "light" | "dark"): string {
  return MAP_STYLE_URL[theme];
}

const DARK_TINT = {
  background: "#0e1319",
  water: "#123243",
  waterway: "#1e4d67",
  green: "#16261e",
  land: "#131a21",
  building: "#1b232d",
  road: "#2c333b",
  roadCasing: "#1b2128",
  roadMajor: "#3d4149",
  motorway: "#6d5733",
  boundary: "#2a323b",
  text: "#b3bcc6",
  waterText: "#82aec6",
  halo: "#0b0f14",
} as const;

/**
 * Style "dark" bawaan nyaris tanpa kontras: air, jalan, dan darat sama-sama
 * gelap. Warnanya ditimpa per layer supaya kota tetap terbaca dan berwarna.
 */
export function tintDarkMap(map: MapLibreMap) {
  const layers = map.getStyle()?.layers ?? [];
  for (const { id, type } of layers) {
    try {
      if (type === "background") {
        map.setPaintProperty(id, "background-color", DARK_TINT.background);
      } else if (type === "symbol") {
        map.setPaintProperty(id, "text-color", /water/.test(id) ? DARK_TINT.waterText : DARK_TINT.text);
        map.setPaintProperty(id, "text-halo-color", DARK_TINT.halo);
      } else if (type === "fill" || type === "line") {
        const prop = type === "fill" ? "fill-color" : "line-color";
        if (/casing/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.roadCasing);
        else if (/waterway|water/.test(id))
          map.setPaintProperty(id, prop, type === "fill" ? DARK_TINT.water : DARK_TINT.waterway);
        else if (/park|wood|grass|green|cemetery/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.green);
        else if (/building/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.building);
        else if (/landuse|landcover/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.land);
        else if (/motorway/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.motorway);
        else if (/primary|trunk|secondary|tertiary/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.roadMajor);
        else if (/highway|tunnel|bridge|railway|path|aeroway/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.road);
        else if (/boundary/.test(id)) map.setPaintProperty(id, prop, DARK_TINT.boundary);
      }
    } catch {
      // Layer tanpa properti warna tersebut (mis. symbol ikon saja) dilewati.
    }
  }
}

function addBuildings(map: MapLibreMap, theme: "light" | "dark") {
  if (!map.getSource("openmaptiles") || map.getLayer("virtualy-buildings-3d")) return;
  map.addLayer({
    id: "virtualy-buildings-3d",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 14.5,
    paint: {
      "fill-extrusion-color": theme === "dark" ? "#1c2530" : "#e4e1db",
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.7,
    },
  });
}

function create3DToggleControl(): import("maplibre-gl").IControl {
  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;
  let mapInstance: MapLibreMap | null = null;
  let syncState: (() => void) | null = null;

  return {
    onAdd(map) {
      mapInstance = map;
      container = document.createElement("div");
      container.className = "maplibregl-ctrl maplibregl-ctrl-group";

      button = document.createElement("button");
      button.type = "button";
      button.className = "map-3d-toggle";
      button.textContent = "3D";

      syncState = () => {
        if (!button || !mapInstance) return;
        const is3D = mapInstance.getPitch() >= 5;
        button.setAttribute("aria-pressed", String(is3D));
        button.setAttribute(
          "aria-label",
          is3D ? "Ubah peta ke tampilan 2D datar" : "Kembalikan peta ke mode 3D",
        );
        button.title = is3D ? "Mode 2D datar" : "Kembalikan mode 3D";
      };

      button.addEventListener("click", () => {
        if (!mapInstance) return;
        const is3D = mapInstance.getPitch() >= 5;
        mapInstance.easeTo({
          pitch: is3D ? 0 : 45,
          duration: 450,
          essential: true,
        });
      });

      map.on("pitch", syncState);
      map.on("pitchend", syncState);
      syncState();

      container.appendChild(button);
      return container;
    },
    onRemove() {
      if (mapInstance && syncState) {
        mapInstance.off("pitch", syncState);
        mapInstance.off("pitchend", syncState);
      }
      container?.remove();
      container = null;
      button = null;
      mapInstance = null;
      syncState = null;
    },
  };
}

/** Kontrol "lokasi saya": meminta lokasi perangkat lalu memusatkan peta ke sana. */
function createLocateControl(onLocate: () => Promise<void> | void): import("maplibre-gl").IControl {
  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;

  return {
    onAdd() {
      container = document.createElement("div");
      container.className = "maplibregl-ctrl maplibregl-ctrl-group";

      button = document.createElement("button");
      button.type = "button";
      button.className = "map-locate-btn";
      button.setAttribute("aria-label", "Tampilkan lokasi saya di peta");
      button.title = "Lokasi saya";
      button.innerHTML =
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>' +
        '<path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22"/></svg>';

      button.addEventListener("click", () => {
        const target = button;
        if (!target || target.disabled) return;
        target.disabled = true;
        target.classList.add("is-locating");
        void Promise.resolve()
          .then(() => onLocate())
          .catch(() => undefined)
          .finally(() => {
            target.disabled = false;
            target.classList.remove("is-locating");
          });
      });

      container.appendChild(button);
      return container;
    },
    onRemove() {
      container?.remove();
      container = null;
      button = null;
    },
  };
}

export interface StoreMapHandle {
  flyTo: (
    position: LngLat,
    options?: { zoom?: number; pitch?: number; duration?: number; offset?: number },
  ) => Promise<void>;
}

interface StoreMapProps {
  stores: readonly StoreRecord[];
  selectedId: string | null;
  theme: "light" | "dark";
  userPosition: LngLat | null;
  sidebarOpen?: boolean;
  onSelect: (storeId: string | null) => void;
  /** Dipanggil tombol "lokasi saya" di bawah tombol 3D. */
  onLocate: () => Promise<void> | void;
  popup: ReactNode;
}

function computeMapPadding(container: HTMLElement, sidebarOpen: boolean) {
  if (!sidebarOpen) return { top: 0, right: 0, bottom: 0, left: 0 };
  const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
  if (isDesktop) {
    return { top: 0, right: 0, bottom: 0, left: Math.min(360, Math.floor(container.clientWidth * 0.45)) };
  }
  return { top: 0, right: 0, bottom: 0, left: 0 };
}

function tagLabel(store: StoreRecord): string {
  return store.rating_count === 0
    ? "Baru"
    : store.rating_avg.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const StoreMap = forwardRef<StoreMapHandle, StoreMapProps>(function StoreMap(
  { stores, selectedId, theme, userPosition, sidebarOpen = true, onSelect, onLocate, popup },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libRef = useRef<typeof import("maplibre-gl") | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const userMarkerRef = useRef<Marker | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const themeRef = useRef(theme);
  const sidebarOpenRef = useRef(sidebarOpen);
  const prevSidebarOpenRef = useRef<boolean | null>(null);
  const onSelectRef = useRef(onSelect);
  const onLocateRef = useRef(onLocate);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [popupNode, setPopupNode] = useState<HTMLDivElement | null>(null);

  sidebarOpenRef.current = sidebarOpen;
  onSelectRef.current = onSelect;
  onLocateRef.current = onLocate;

  useImperativeHandle(ref, () => ({
    flyTo: (position, options = {}) =>
      new Promise<void>((resolve) => {
        const map = mapRef.current;
        if (!map) {
          resolve();
          return;
        }
        const pad = map.getPadding();
        const visibleHeight = Math.max(200, map.getContainer().clientHeight - (pad.top ?? 0) - (pad.bottom ?? 0));
        map.once("moveend", () => resolve());
        map.flyTo({
          center: [position.lng, position.lat],
          zoom: options.zoom ?? 16,
          pitch: options.pitch ?? 45,
          duration: options.duration ?? 1400,
          essential: true,
          // Geser pin ke bawah agar kartu popup di atasnya muat di layar.
          offset: [0, options.offset ?? Math.min(280, visibleHeight * 0.4)],
        });
      }),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;
    let resizeFrame = 0;
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (resizeFrame) cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(() => {
              resizeFrame = 0;
              const map = mapRef.current;
              if (!map) return;
              map.resize();
              map.setPadding(computeMapPadding(container, sidebarOpenRef.current));
            });
          })
        : null;
    observer?.observe(container);

    void import("maplibre-gl")
      .then((maplibre) => {
        if (disposed) return;
        libRef.current = maplibre;
        const map = new maplibre.Map({
          container,
          style: mapStyle(themeRef.current),
          center: [BANDUNG_CENTER.lng, BANDUNG_CENTER.lat],
          zoom: 12.6,
          pitch: 30,
          attributionControl: false,
        });
        map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "top-right");
        map.addControl(create3DToggleControl(), "top-right");
        // Ditambahkan setelah tombol 3D agar tampil tepat di bawahnya.
        map.addControl(createLocateControl(() => onLocateRef.current()), "top-right");
        map.addControl(new maplibre.AttributionControl({ compact: true }), "top-right");
        const collapseAttribution = () => {
          const attrib = container.querySelector(".maplibregl-ctrl-attrib");
          if (!attrib) return;
          attrib.classList.remove("maplibregl-compact-show");
          attrib.removeAttribute("open");
        };
        collapseAttribution();
        map.on("style.load", () => {
          if (themeRef.current === "dark") tintDarkMap(map);
          addBuildings(map, themeRef.current);
          collapseAttribution();
        });
        map.on("click", () => onSelectRef.current(null));
        map.on("error", (event) => {
          if (!map.loaded() && event.error?.message) setFailed(event.error.message);
        });
        map.once("load", () => {
          if (disposed) return;
          collapseAttribution();
          map.setPadding(computeMapPadding(container, sidebarOpenRef.current));
          prevSidebarOpenRef.current = sidebarOpenRef.current;
          setReady(true);
        });

        const node = document.createElement("div");
        popupRef.current = new maplibre.Popup({
          closeButton: false,
          closeOnClick: false,
          maxWidth: "min(360px, 92vw)",
          anchor: "bottom",
          offset: 48,
          className: "store-popup",
          focusAfterOpen: false,
        }).setDOMContent(node);
        setPopupNode(node);
        mapRef.current = map;
      })
      .catch((reason: unknown) => {
        if (!disposed) setFailed(reason instanceof Error ? reason.message : String(reason));
      });

    const markers = markersRef.current;
    return () => {
      disposed = true;
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      observer?.disconnect();
      markers.forEach((marker) => marker.remove());
      markers.clear();
      popupRef.current?.remove();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    themeRef.current = theme;
    const map = mapRef.current;
    if (!map || !ready) return;
    map.setStyle(mapStyle(theme));
  }, [theme, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    if (!map || !container || !ready) return;
    if (prevSidebarOpenRef.current === sidebarOpen) return;
    prevSidebarOpenRef.current = sidebarOpen;
    const next = computeMapPadding(container, sidebarOpen);
    const current = map.getPadding();
    // Di ponsel padding selalu nol; easeTo yang tidak mengubah apa pun justru
    // membatalkan flyTo ke toko yang baru dipilih sehingga kartu toko terpotong.
    if (
      current.top === next.top &&
      current.right === next.right &&
      current.bottom === next.bottom &&
      current.left === next.left
    ) {
      return;
    }
    map.easeTo({ padding: next, duration: 220 });
  }, [sidebarOpen, ready]);

  // Sinkronkan marker dengan daftar toko; marker baru muncul tanpa muat ulang halaman.
  useEffect(() => {
    const map = mapRef.current;
    const maplibre = libRef.current;
    if (!map || !maplibre || !ready) return;
    const markers = markersRef.current;
    const ids = new Set(stores.map((store) => store.id));

    markers.forEach((marker, id) => {
      if (!ids.has(id)) {
        marker.remove();
        markers.delete(id);
      }
    });

    for (const store of stores) {
      let marker = markers.get(store.id);
      if (!marker) {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "store-tag";
        element.addEventListener("click", (event) => {
          event.stopPropagation();
          onSelectRef.current(element.dataset.storeId ?? null);
        });
        marker = new maplibre.Marker({ element, anchor: "bottom" })
          .setLngLat([store.longitude, store.latitude])
          .addTo(map);
        markers.set(store.id, marker);
      }
      const element = marker.getElement();
      element.dataset.storeId = store.id;
      element.setAttribute("aria-label", `${store.name}, ${tagLabel(store) === "Baru" ? "toko baru" : `rating ${tagLabel(store)}`}`);
      element.innerHTML = `<span class="store-tag__body"><span class="store-tag__hole"></span><span class="store-tag__text">${tagLabel(store)}</span></span><span class="store-tag__string"></span>`;
      element.classList.toggle("is-new", store.rating_count === 0);
    }
  }, [stores, ready]);

  useEffect(() => {
    markersRef.current.forEach((marker, id) => {
      const selected = id === selectedId;
      marker.getElement().classList.toggle("is-selected", selected);
      marker.getElement().style.zIndex = selected ? "2" : "";
    });
    const map = mapRef.current;
    const popupInstance = popupRef.current;
    if (!map || !popupInstance || !ready) return;
    const store = stores.find((item) => item.id === selectedId);
    if (!store) {
      popupInstance.remove();
      return;
    }
    popupInstance.setLngLat([store.longitude, store.latitude]);
    if (!popupInstance.isOpen()) popupInstance.addTo(map);
  }, [selectedId, stores, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibre = libRef.current;
    if (!map || !maplibre || !ready) return;
    if (!userPosition) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    if (!userMarkerRef.current) {
      const element = document.createElement("span");
      element.className = "user-dot";
      element.setAttribute("aria-label", "Lokasi Anda");
      userMarkerRef.current = new maplibre.Marker({ element }).setLngLat([userPosition.lng, userPosition.lat]).addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userPosition.lng, userPosition.lat]);
    }
  }, [userPosition, ready]);

  return (
    <div className="relative size-full">
      <div ref={containerRef} className="size-full" aria-label="Peta toko fesyen" role="region" />
      {!ready && !failed ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-canvas-soft text-sm text-muted">
          Memuat peta kota
        </div>
      ) : null}
      {failed ? (
        <div className="absolute inset-0 grid place-items-center bg-canvas-soft p-8 text-center text-sm text-muted">
          <p className="max-w-sm">
            Peta tidak dapat dimuat. Periksa koneksi internet atau dukungan WebGL di browser ini.
          </p>
        </div>
      ) : null}
      {popupNode ? createPortal(popup, popupNode) : null}
    </div>
  );
});
