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
import type { Map as MapLibreMap, Marker, Popup, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { StoreRecord } from "@/dashboard/stores";
import type { LngLat } from "@/dashboard/spatial";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
export const BANDUNG_CENTER: LngLat = { lng: 107.6098, lat: -6.9147 };

export function mapStyle(theme: "light" | "dark"): string | StyleSpecification {
  if (MAPBOX_TOKEN) {
    const styleId = theme === "dark" ? "dark-v11" : "light-v11";
    return {
      version: 8,
      sources: {
        mapbox: {
          type: "raster",
          tiles: [
            `https://api.mapbox.com/styles/v1/mapbox/${styleId}/tiles/512/{z}/{x}/{y}@2x?access_token=${MAPBOX_TOKEN}`,
          ],
          tileSize: 512,
          attribution: "© Mapbox © OpenStreetMap",
        },
      },
      layers: [{ id: "mapbox", type: "raster", source: "mapbox" }],
    };
  }
  return `https://tiles.openfreemap.org/styles/${theme === "dark" ? "dark" : "positron"}`;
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
      "fill-extrusion-color": theme === "dark" ? "#22303f" : "#e4e1db",
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.7,
    },
  });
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
  onSelect: (storeId: string | null) => void;
  popup: ReactNode;
}

function tagLabel(store: StoreRecord): string {
  return store.rating_count === 0
    ? "Baru"
    : store.rating_avg.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const StoreMap = forwardRef<StoreMapHandle, StoreMapProps>(function StoreMap(
  { stores, selectedId, theme, userPosition, onSelect, popup },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const libRef = useRef<typeof import("maplibre-gl") | null>(null);
  const markersRef = useRef(new Map<string, Marker>());
  const userMarkerRef = useRef<Marker | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const themeRef = useRef(theme);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [popupNode, setPopupNode] = useState<HTMLDivElement | null>(null);

  onSelectRef.current = onSelect;

  useImperativeHandle(ref, () => ({
    flyTo: (position, options = {}) =>
      new Promise<void>((resolve) => {
        const map = mapRef.current;
        if (!map) {
          resolve();
          return;
        }
        map.once("moveend", () => resolve());
        map.flyTo({
          center: [position.lng, position.lat],
          zoom: options.zoom ?? 16,
          pitch: options.pitch ?? 45,
          duration: options.duration ?? 1400,
          essential: true,
          // Geser pin ke bawah agar kartu popup di atasnya muat di layar.
          offset: [0, options.offset ?? Math.min(280, map.getContainer().clientHeight * 0.4)],
        });
      }),
  }));

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let disposed = false;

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
          attributionControl: { compact: true },
        });
        map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "bottom-right");
        map.on("style.load", () => addBuildings(map, themeRef.current));
        map.on("click", () => onSelectRef.current(null));
        map.on("error", (event) => {
          if (!map.loaded() && event.error?.message) setFailed(event.error.message);
        });
        map.once("load", () => {
          if (!disposed) setReady(true);
        });

        const node = document.createElement("div");
        popupRef.current = new maplibre.Popup({
          closeButton: false,
          closeOnClick: false,
          maxWidth: "336px",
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
