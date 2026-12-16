"use client";

import { useEffect, useId, useState, type ChangeEvent } from "react";
import { HelpCircle, ImagePlus, RotateCcw, Trash2, X } from "lucide-react";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { DESIGNER_TOUR_KEY, DESIGNER_TOUR_STEPS } from "@/components/tour/panel-tour-steps";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { ImageCropper } from "@/components/ui/ImageCropper";
import {
  FLOOR_STYLES,
  LIGHTING_MOODS,
  THEME_PRESETS,
  THEME_PRESET_IDS,
  WINDOW_VIEWS,
  themeFromPreset,
  type FloorStyle,
  type LightingMood,
  type StoreTheme,
  type WindowView,
} from "@/store3d/store-theme";

const FLOOR_LABELS: Record<FloorStyle, string> = {
  kayu: "Kayu",
  beton: "Beton",
  marmer: "Marmer",
  karpet: "Karpet",
};
const LIGHTING_LABELS: Record<LightingMood, string> = {
  hangat: "Hangat",
  netral: "Netral",
  dingin: "Putih dingin",
};
const VIEW_LABELS: Record<WindowView, string> = {
  alam: "Danau & gunung",
  kota: "Gedung kota",
};
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 10_000_000;
const LOGO_MAX_SIDE = 320;

/** Perkecil logo agar muat di database dan localStorage (±50 KB). */
async function compressLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Gambar logo tidak dapat dibaca."));
      element.src = url;
    });
    const scale = Math.min(1, LOGO_MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas tidak tersedia untuk memproses logo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", 0.9);
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface StoreDesignerProps {
  open: boolean;
  storeName: string;
  /** Desain yang sedang tersimpan. */
  theme: StoreTheme;
  /** Pratinjau langsung di ruang 3D tanpa menyimpan. */
  onPreview: (theme: StoreTheme) => void;
  onSave: (theme: StoreTheme) => Promise<void>;
  onReset: () => Promise<void>;
  onClose: () => void;
}

export function StoreDesigner({ open, storeName, theme, onPreview, onSave, onReset, onClose }: StoreDesignerProps) {
  const id = useId();
  const [draft, setDraft] = useState(theme);
  const [sourceLogoFile, setSourceLogoFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tour = useSpotlightTour({
    storageKey: DESIGNER_TOUR_KEY,
    steps: DESIGNER_TOUR_STEPS,
    activeAllowed: open,
    autoStart: true,
    autoStartDelayMs: 360,
    blocked: busy || Boolean(cropFile),
    syncDeps: [open],
  });

  useEffect(() => {
    if (open) {
      setDraft(theme);
      setSourceLogoFile(null);
      setCropFile(null);
      setError(null);
    }
  }, [open, theme]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy && !cropFile && !tour.open) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, busy, cropFile, tour.open, onClose]);

  if (!open) return null;

  const update = (patch: Partial<StoreTheme>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onPreview(next);
  };

  const pickPreset = (preset: StoreTheme["preset"]) => {
    update(themeFromPreset(preset, { logoUrl: draft.logoUrl, tagline: draft.tagline }));
  };

  const onLogo = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    if (!LOGO_TYPES.includes(file.type)) {
      setError("Logo harus berformat PNG, JPG, atau WebP.");
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      setError("Ukuran logo maksimal 10 MB.");
      return;
    }
    setSourceLogoFile(file);
    setCropFile(file);
  };

  const applyCroppedLogo = async (cropped: File) => {
    setError(null);
    try {
      update({ logoUrl: await compressLogo(cropped) });
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  const colorField = (key: "wallColor" | "floorColor" | "accentColor" | "rackColor", label: string) => (
    <label className="flex items-center justify-between gap-3 text-sm" htmlFor={`${id}-${key}`}>
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-xs text-muted">{draft[key]}</span>
        <input
          id={`${id}-${key}`}
          type="color"
          value={draft[key]}
          onChange={(event) => update({ [key]: event.target.value.toUpperCase() })}
          className="h-8 w-10 cursor-pointer rounded border border-line bg-transparent p-0.5"
        />
      </span>
    </label>
  );

  const choice = <T extends string>(
    name: string,
    options: readonly T[],
    labels: Record<T, string>,
    value: T,
    onChange: (value: T) => void,
  ) => (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">{name}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            aria-pressed={value === option}
            className={`rounded-lg border px-3 py-1.5 text-sm ${
              value === option ? "border-primary bg-primary text-white" : "border-line hover:bg-canvas-soft"
            }`}
          >
            {labels[option]}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      <aside
        className="absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-line bg-surface text-ink shadow-xl"
        aria-label="Desain toko 3D"
      >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <p className="text-xs font-medium text-muted">{storeName}</p>
          <h2 className="text-lg font-semibold">Desain Toko 3D</h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={tour.restart}
            disabled={busy}
            className="rounded-lg p-2 text-muted hover:bg-canvas-soft hover:text-ink disabled:opacity-50"
            aria-label="Panduan desain toko"
            title="Panduan desain toko"
          >
            <HelpCircle className="size-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg p-2 text-muted hover:bg-canvas-soft disabled:opacity-50"
            aria-label="Tutup tanpa menyimpan"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-4">
        <fieldset data-tour="designer-presets" className="space-y-2">
          <legend className="text-sm font-semibold">Gaya dasar</legend>
          <div className="grid grid-cols-2 gap-2">
            {THEME_PRESET_IDS.map((presetId) => {
              const preset = THEME_PRESETS[presetId];
              const active = draft.preset === presetId;
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => pickPreset(presetId)}
                  aria-pressed={active}
                  className={`rounded-xl border p-2 text-left ${active ? "border-primary ring-1 ring-primary" : "border-line hover:bg-canvas-soft"}`}
                >
                  <span className="flex h-8 overflow-hidden rounded-md border border-line" aria-hidden="true">
                    <span className="flex-1" style={{ background: preset.theme.wallColor }} />
                    <span className="flex-1" style={{ background: preset.theme.floorColor }} />
                    <span className="w-3" style={{ background: preset.theme.accentColor }} />
                  </span>
                  <span className="mt-1.5 block text-sm font-medium">{preset.label}</span>
                  <span className="block text-xs leading-snug text-muted">{preset.description}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <section data-tour="designer-branding" className="space-y-3">
          <h3 className="text-sm font-semibold">Papan nama</h3>
          <div className="flex items-center gap-3">
            <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-white">
              {draft.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={draft.logoUrl} alt="Logo toko" className="max-h-full max-w-full object-contain" />
              ) : (
                <ImagePlus className="size-6 text-muted" aria-hidden="true" />
              )}
            </span>
            <div className="flex flex-wrap gap-2">
              <label className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-canvas-soft">
                {draft.logoUrl ? "Ganti logo" : "Unggah logo"}
                <input type="file" accept={LOGO_TYPES.join(",")} className="sr-only" onChange={onLogo} />
              </label>
              {draft.logoUrl && sourceLogoFile ? (
                <button
                  type="button"
                  onClick={() => setCropFile(sourceLogoFile)}
                  disabled={busy}
                  className="rounded-lg border border-line px-3 py-1.5 text-sm hover:bg-canvas-soft disabled:opacity-50"
                >
                  Potong ulang
                </button>
              ) : null}
              {draft.logoUrl ? (
                <button
                  type="button"
                  onClick={() => {
                    update({ logoUrl: null });
                    setSourceLogoFile(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-line px-3 py-1.5 text-sm text-danger hover:bg-canvas-soft"
                >
                  <Trash2 className="size-4" aria-hidden="true" /> Hapus
                </button>
              ) : null}
            </div>
          </div>
          <p className="text-xs text-muted">PNG, JPG, atau WebP (1:1). Bisa dipotong agar pas di kotak papan nama 3D.</p>
          <label className="block space-y-1 text-sm" htmlFor={`${id}-tagline`}>
            <span>Tagline</span>
            <input
              id={`${id}-tagline`}
              type="text"
              maxLength={60}
              value={draft.tagline}
              onChange={(event) => update({ tagline: event.target.value })}
              placeholder="Mis. Sepatu lari buatan lokal"
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm"
            />
          </label>
        </section>

        <div data-tour="designer-palette" className="space-y-6">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Warna</h3>
            {colorField("accentColor", "Aksen & papan nama")}
            {colorField("wallColor", "Dinding")}
            {colorField("floorColor", "Lantai")}
            {colorField("rackColor", "Rangka rak")}
          </section>

          {choice("Lantai", FLOOR_STYLES, FLOOR_LABELS, draft.floorStyle, (floorStyle) => update({ floorStyle }))}
          {choice("Lampu", LIGHTING_MOODS, LIGHTING_LABELS, draft.lighting, (lighting) => update({ lighting }))}
          {choice("Pemandangan jendela", WINDOW_VIEWS, VIEW_LABELS, draft.windowView, (windowView) => update({ windowView }))}
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div data-tour="designer-actions" className="flex items-center justify-between gap-3 border-t border-line px-5 py-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(onReset)}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted hover:bg-canvas-soft disabled:opacity-50"
        >
          <RotateCcw className="size-4" aria-hidden="true" /> Bawaan
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => onSave({ ...draft, tagline: draft.tagline.replace(/\s+/g, " ").trim() }))}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {busy ? "Menyimpan…" : "Simpan desain"}
        </button>
      </div>
    </aside>

      {cropFile ? (
        <ImageCropper
          file={cropFile}
          aspect={1}
          fitMode="contain"
          preserveTransparency
          outputMaxSide={640}
          kicker="Potong logo toko"
          title="Sesuaikan logo papan nama"
          hint="Atur posisi dan zoom agar logo pas di bingkai kotak 1:1 papan nama toko 3D."
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => {
            setCropFile(null);
            void applyCroppedLogo(cropped);
          }}
        />
      ) : null}

      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={DESIGNER_TOUR_STEPS.length}
        direction={tour.direction}
        instant={tour.instant}
        targetBox={tour.targetBox}
        viewport={tour.viewport}
        onNext={() => tour.next()}
        onPrev={() => tour.prev()}
        onGoTo={tour.goTo}
        onSkip={tour.skip}
      />
    </>
  );
}
