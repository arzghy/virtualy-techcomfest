"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { HelpCircle, ImagePlus, LocateFixed, MapPin, Search, X } from "lucide-react";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { CREATE_STORE_TOUR_KEY, buildCreateStoreTourSteps } from "@/components/tour/panel-tour-steps";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { Button } from "@/components/ui/button";
import { ImageCropper } from "@/components/ui/ImageCropper";
import { reverseGeocode, searchPlaces, type GeocodeResult } from "@/dashboard/geocode";
import { formatCoordinates, isValidLngLat, roundCoord, toGeoPoint, type LngLat } from "@/dashboard/spatial";
import { FACADE_COLORS, createStore, prepareStoreImage, updateStore, type StoreRecord } from "@/dashboard/stores";
import { uploadImage } from "@/lib/upload-image";
import { BANDUNG_CENTER, mapStyle, tintDarkMap } from "./StoreMap";

interface CreateStoreDrawerProps {
  open: boolean;
  ownerId: string;
  theme: "light" | "dark";
  initialPosition: LngLat | null;
  /** Toko yang sedang diubah. Kosong berarti membuat toko baru. */
  store?: StoreRecord | null;
  onClose: () => void;
  onCreated: (store: StoreRecord) => void;
}

const fieldClass =
  "w-full rounded-lg border border-line bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-muted transition-colors focus:border-cornflower focus:outline-none";

const STORE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const STORE_IMAGE_MAX_BYTES = 10 * 1024 * 1024;

export function CreateStoreDrawer({ open, ownerId, theme, initialPosition, store = null, onClose, onCreated }: CreateStoreDrawerProps) {
  const editing = store !== null;
  const formId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const geocodeAbort = useRef<AbortController | null>(null);

  const [name, setName] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [sourceImageFile, setSourceImageFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [position, setPosition] = useState<LngLat | null>(null);
  const [address, setAddress] = useState("");
  const [addressBusy, setAddressBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [facadeColor, setFacadeColor] = useState<string>(FACADE_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const tourSteps = useMemo(() => buildCreateStoreTourSteps({ editing }), [editing]);
  const tour = useSpotlightTour({
    storageKey: CREATE_STORE_TOUR_KEY,
    steps: tourSteps,
    activeAllowed: open,
    autoStart: true,
    autoStartDelayMs: 360,
    blocked: saving || imageBusy || Boolean(cropFile),
    syncDeps: [open, editing],
  });

  // Reset form setiap kali drawer dibuka.
  useEffect(() => {
    if (!open) return;
    setName(store?.name ?? "");
    setImage(store?.image_url ?? null);
    setSourceImageFile(null);
    setCropFile(null);
    setPosition(store ? { lng: store.longitude, lat: store.latitude } : null);
    setAddress(store?.address ?? "");
    setFacadeColor(store?.facade_color ?? FACADE_COLORS[0]);
    setQuery("");
    setResults([]);
    setError(null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => nameRef.current?.focus(), 50);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, store]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !cropFile && !saving && !tour.open) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, cropFile, saving, tour.open, onClose]);

  const placePin = (next: LngLat, options: { fly?: boolean; lookup?: boolean } = {}) => {
    const rounded = { lng: roundCoord(next.lng), lat: roundCoord(next.lat) };
    if (!isValidLngLat(rounded)) return;
    setPosition(rounded);
    markerRef.current?.setLngLat([rounded.lng, rounded.lat]);
    if (options.fly) mapRef.current?.flyTo({ center: [rounded.lng, rounded.lat], zoom: 16.5, duration: 900 });
    if (options.lookup === false) return;
    geocodeAbort.current?.abort();
    const controller = new AbortController();
    geocodeAbort.current = controller;
    setAddressBusy(true);
    void reverseGeocode(rounded, controller.signal).then((label) => {
      if (controller.signal.aborted) return;
      setAddressBusy(false);
      if (label) setAddress(label);
    });
  };
  const placePinRef = useRef(placePin);
  placePinRef.current = placePin;

  // Peta mini pemilih lokasi.
  useEffect(() => {
    if (!open) return;
    const container = pickerRef.current;
    if (!container) return;
    let disposed = false;
    const storePosition = store ? { lng: store.longitude, lat: store.latitude } : null;
    const pinned = storePosition ?? initialPosition;
    const start = pinned ?? BANDUNG_CENTER;

    void import("maplibre-gl").then((maplibre) => {
      if (disposed) return;
      const map = new maplibre.Map({
        container,
        style: mapStyle(theme),
        center: [start.lng, start.lat],
        zoom: pinned ? 15 : 12.5,
        attributionControl: { compact: true },
      });
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      if (theme === "dark") map.on("style.load", () => tintDarkMap(map));
      const element = document.createElement("span");
      element.className = "picker-pin";
      const marker = new maplibre.Marker({ element, draggable: true, anchor: "bottom" })
        .setLngLat([start.lng, start.lat]);
      marker.on("dragend", () => {
        const { lng, lat } = marker.getLngLat();
        placePinRef.current({ lng, lat });
      });
      map.on("click", (event) => {
        if (!markerRef.current?.getElement().isConnected) marker.addTo(map);
        placePinRef.current({ lng: event.lngLat.lng, lat: event.lngLat.lat });
      });
      markerRef.current = marker;
      mapRef.current = map;
      if (storePosition) {
        // Alamat toko yang sudah ada tidak ditimpa hasil geocode otomatis.
        marker.addTo(map);
        placePinRef.current(storePosition, { lookup: false });
      } else if (initialPosition) {
        marker.addTo(map);
        placePinRef.current(initialPosition);
      }
    });

    return () => {
      disposed = true;
      geocodeAbort.current?.abort();
      markerRef.current?.remove();
      markerRef.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Peta dibuat sekali per pembukaan drawer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Pencarian alamat dengan jeda ketik.
  useEffect(() => {
    if (!open || query.trim().length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchPlaces(query, controller.signal).then((found) => {
        if (controller.signal.aborted) return;
        setResults(found);
        setSearching(false);
      });
    }, 450);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  const ensureMarker = () => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (map && marker && !marker.getElement().isConnected) marker.addTo(map);
  };

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setError("Browser ini tidak mendukung lokasi perangkat.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setLocating(false);
        ensureMarker();
        placePin({ lng: result.coords.longitude, lat: result.coords.latitude }, { fly: true });
      },
      () => {
        setLocating(false);
        setError("Lokasi perangkat tidak diizinkan. Pilih titik toko langsung di peta.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const pickStoreImage = (file: File | undefined) => {
    if (!file) return;
    if (!STORE_IMAGE_TYPES.has(file.type)) {
      setError("Pilih berkas gambar JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > STORE_IMAGE_MAX_BYTES) {
      setError("Ukuran foto maksimal 10 MB.");
      return;
    }
    setError(null);
    setSourceImageFile(file);
    setCropFile(file);
  };

  const applyCroppedStoreImage = async (cropped: File) => {
    setImageBusy(true);
    setError(null);
    try {
      setImage(await prepareStoreImage(cropped));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setImageBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setError(null);
    if (!name.trim()) {
      setError("Isi nama toko.");
      nameRef.current?.focus();
      return;
    }
    if (!position) {
      setError("Tentukan lokasi toko di peta, lewat pencarian alamat, atau lokasi Anda.");
      return;
    }
    if (!address.trim()) {
      setError("Isi alamat toko.");
      return;
    }
    setSaving(true);
    try {
      // Foto lama berupa URL tidak perlu diunggah ulang; hanya foto baru (data URL).
      const imageUrl = image?.startsWith("data:") ? await uploadImage("store-images", image) : image;
      const saved = store
        ? await updateStore(store.id, { name, imageUrl, facadeColor, address, position })
        : await createStore({ ownerId, name, imageUrl, address, position });
      onCreated(saved);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby={`${formId}-title`}>
      <button type="button" className="drawer-backdrop absolute inset-0 bg-[rgba(13,24,41,0.4)]" aria-label="Tutup" onClick={onClose} />
      <form
        onSubmit={submit}
        className="drawer-panel relative flex h-full w-full max-w-[520px] flex-col border-l border-line bg-canvas"
        noValidate
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
          <div>
            <h2 id={`${formId}-title`} className="font-display text-2xl font-semibold tracking-[-0.02em]">
              {editing ? "Ubah profil toko" : "Buat toko"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {editing ? "Perubahan langsung tampil di peta setelah disimpan" : "Toko langsung muncul di peta setelah disimpan"}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={tour.restart}
              disabled={saving}
              className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-canvas-soft hover:text-ink disabled:opacity-50"
              aria-label="Panduan profil toko"
              title="Panduan profil toko"
            >
              <HelpCircle className="size-[18px]" strokeWidth={1.5} />
            </button>
            <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-lg text-muted transition-colors hover:bg-canvas-soft hover:text-ink" aria-label="Tutup">
              <X className="size-[18px]" strokeWidth={1.5} />
            </button>
          </div>
        </header>

        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
          <div data-tour="store-form-identity" className="space-y-8">
            <section className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`${formId}-image`}>Foto toko</label>
            <label
              htmlFor={`${formId}-image`}
              className="group relative grid aspect-video cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-line bg-canvas-soft transition-colors hover:border-cornflower"
            >
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt="Pratinjau foto toko" className="size-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm text-muted">
                  <ImagePlus className="size-[18px]" strokeWidth={1.5} />
                  {imageBusy ? "Memproses foto" : "Pilih foto tampak depan, JPG, PNG, atau WebP"}
                </span>
              )}
            </label>
            <input
              id={`${formId}-image`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                pickStoreImage(file);
              }}
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-muted">Opsional (16:9). Foto bisa dipotong agar pas di kartu peta</p>
              {image ? (
                <div className="flex shrink-0 items-center gap-3">
                  {sourceImageFile ? (
                    <button
                      type="button"
                      onClick={() => setCropFile(sourceImageFile)}
                      disabled={imageBusy || saving}
                      className="text-xs font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
                    >
                      Potong ulang
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setImage(null);
                      setSourceImageFile(null);
                    }}
                    className="text-xs font-medium text-danger underline-offset-4 hover:underline"
                  >
                    Hapus foto
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          {editing ? (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Warna fasad di peta</legend>
              <div className="flex flex-wrap gap-2">
                {FACADE_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setFacadeColor(color)}
                    aria-label={`Warna fasad ${color}`}
                    aria-pressed={facadeColor.toUpperCase() === color}
                    className={`size-8 rounded-lg ring-offset-2 ring-offset-canvas transition-shadow ${
                      facadeColor.toUpperCase() === color ? "ring-2 ring-primary" : "ring-1 ring-line hover:ring-cornflower"
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </fieldset>
          ) : null}

          <section className="space-y-2">
            <label className="text-sm font-medium" htmlFor={`${formId}-name`}>Nama toko</label>
            <input
              ref={nameRef}
              id={`${formId}-name`}
              className={fieldClass}
              value={name}
              maxLength={150}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Batik Sekar Arum"
              autoComplete="off"
            />
          </section>
          </div>

          <section data-tour="store-form-location" className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">Lokasi toko</span>
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-primary transition-colors hover:bg-canvas-soft disabled:opacity-50"
              >
                <LocateFixed className="size-4" strokeWidth={1.5} />
                {locating ? "Mencari lokasi" : "Gunakan lokasi saya"}
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" strokeWidth={1.5} />
              <input
                className={`${fieldClass} pl-9`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari alamat"
                aria-label="Cari alamat toko"
              />
              {query.trim().length >= 3 ? (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-canvas py-1 shadow-[0_8px_24px_rgba(29,53,87,0.12)]">
                  {searching ? <li className="px-3 py-2 text-sm text-muted">Mencari</li> : null}
                  {!searching && results.length === 0 ? (
                    <li className="px-3 py-2 text-sm text-muted">Alamat tidak ditemukan</li>
                  ) : null}
                  {results.map((result) => (
                    <li key={`${result.lng},${result.lat}`}>
                      <button
                        type="button"
                        className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-canvas-soft"
                        onClick={() => {
                          ensureMarker();
                          placePin(result, { fly: true, lookup: false });
                          setAddress(result.label);
                          setQuery("");
                        }}
                      >
                        <MapPin className="mt-0.5 size-4 shrink-0 text-muted" strokeWidth={1.5} />
                        <span className="line-clamp-2">{result.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>

            <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-line">
              <div ref={pickerRef} className="size-full" />
              {!position ? (
                <p className="pointer-events-none absolute inset-x-3 top-3 rounded-lg bg-canvas px-3 py-2 text-xs text-muted shadow-sm">
                  Klik peta untuk menaruh pin, lalu geser untuk merapikan titiknya
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor={`${formId}-address`}>Alamat</label>
              <textarea
                id={`${formId}-address`}
                className={`${fieldClass} min-h-[72px] resize-y`}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder={addressBusy ? "Mencari alamat dari titik peta" : "Alamat terisi otomatis dari titik peta"}
              />
            </div>

            {position ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-canvas-soft px-3 py-3 font-mono text-xs text-muted">
                <dt>Koordinat</dt>
                <dd className="text-ink tabular-nums">{formatCoordinates(position)}</dd>
                <dt>GeoJSON</dt>
                <dd className="break-all text-ink tabular-nums">{JSON.stringify(toGeoPoint(position))}</dd>
              </dl>
            ) : null}
          </section>

          {editing ? null : (
            <p className="text-xs text-muted">Toko baru dimulai tanpa rating dan ulasan. Pengunjung bisa menilai setelah toko tampil di peta</p>
          )}
        </div>

        <footer data-tour="store-form-submit" className="flex items-center justify-between gap-4 border-t border-line px-6 py-4">
          <p role="alert" className="min-h-5 text-sm text-danger">{error}</p>
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" onClick={onClose} className="rounded-lg">Batal</Button>
            <Button type="submit" isLoading={saving} className="rounded-lg">{editing ? "Simpan perubahan" : "Simpan toko"}</Button>
          </div>
        </footer>
      </form>

      {cropFile ? (
        <ImageCropper
          file={cropFile}
          aspect={16 / 9}
          outputMaxSide={960}
          kicker="Potong foto toko"
          title="Potong foto tampak depan toko"
          hint="Geser dan zoom foto agar pas di bingkai 16:9 tampilan kartu peta dan popup toko."
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => {
            setCropFile(null);
            void applyCroppedStoreImage(cropped);
          }}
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
        onNext={() => tour.next()}
        onPrev={() => tour.prev()}
        onGoTo={tour.goTo}
        onSkip={tour.skip}
      />
    </div>
  );
}
