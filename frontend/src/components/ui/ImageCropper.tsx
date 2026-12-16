"use client";

import { useCallback, useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Check, Loader2, RotateCcw, RotateCw, X } from "lucide-react";

interface ImageCropperProps {
  file: File;
  /** Rasio lebar / tinggi bingkai potong. Default 4:3 (sama dengan panel detail produk). */
  aspect?: number;
  /** "cover" mengisi penuh bingkai; "contain" memuat gambar utuh terlebih dulu (cocok untuk logo). */
  fitMode?: "cover" | "contain";
  /** Pertahankan transparansi (ekspor PNG) alih-alih memberi latar putih JPEG. */
  preserveTransparency?: boolean;
  /** Sisi terpanjang hasil potongan dalam piksel. */
  outputMaxSide?: number;
  kicker?: string;
  title?: string;
  hint?: string;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

/** Sisi terpanjang bawaan hasil potongan; sejalan dengan kompresi foto produk. */
const DEFAULT_OUTPUT_MAX_SIDE = 1600;

interface Point {
  x: number;
  y: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function baseScaleFor(
  image: HTMLImageElement,
  viewWidth: number,
  viewHeight: number,
  rotation: number,
  fitMode: "cover" | "contain",
): number {
  const swapped = Math.abs(rotation % 180) === 90;
  const baseWidth = swapped ? image.naturalHeight : image.naturalWidth;
  const baseHeight = swapped ? image.naturalWidth : image.naturalHeight;
  return fitMode === "contain"
    ? Math.min(viewWidth / baseWidth, viewHeight / baseHeight)
    : Math.max(viewWidth / baseWidth, viewHeight / baseHeight);
}

/**
 * Melukis gambar ke canvas dengan transform yang sama untuk pratinjau dan hasil akhir.
 * `pixelScale` memetakan ukuran tampilan (CSS px) ke piksel canvas.
 */
function paint(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  viewWidth: number,
  viewHeight: number,
  zoom: number,
  pan: Point,
  rotation: number,
  pixelScale: number,
  fitMode: "cover" | "contain",
  preserveTransparency: boolean,
) {
  const width = Math.max(1, Math.round(viewWidth * pixelScale));
  const height = Math.max(1, Math.round(viewHeight * pixelScale));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;

  const context = canvas.getContext("2d");
  if (!context) return;
  if (preserveTransparency) {
    context.clearRect(0, 0, width, height);
  } else {
    // Latar putih agar PNG transparan tidak menjadi hitam saat diekspor JPEG.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }

  const scale = baseScaleFor(image, viewWidth, viewHeight, rotation, fitMode) * zoom * pixelScale;
  context.save();
  context.translate((viewWidth / 2 + pan.x) * pixelScale, (viewHeight / 2 + pan.y) * pixelScale);
  context.rotate((rotation * Math.PI) / 180);
  context.scale(scale, scale);
  context.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
  context.restore();
}

/**
 * Pemotong foto sebelum diunggah: geser untuk mengatur posisi, atur zoom, dan putar 90°.
 * Rasio bingkai disesuaikan dengan wadah tampilan agar foto pas tanpa terpotong acak.
 */
export function ImageCropper({
  file,
  aspect = 4 / 3,
  fitMode = "cover",
  preserveTransparency = false,
  outputMaxSide = DEFAULT_OUTPUT_MAX_SIDE,
  kicker = "Sesuaikan bingkai foto",
  title = "Sesuaikan foto",
  hint,
  onCancel,
  onConfirm,
}: ImageCropperProps) {
  const id = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; origin: Point } | null>(null);

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const measure = useCallback(() => {
    const node = stageRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    setStage({ width: Math.round(rect.width), height: Math.round(rect.height) });
  }, []);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => {
      setImage(next);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setRotation(0);
      setError(null);
    };
    next.onerror = () => setError("Foto tidak dapat dibaca. Coba pilih file JPEG, PNG, atau WebP lain.");
    next.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    measure();
    const node = stageRef.current;
    if (!node) return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!image || stage.width <= 0 || stage.height <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
    paint(canvas, image, stage.width, stage.height, zoom, pan, rotation, ratio, fitMode, preserveTransparency);
  }, [image, stage, zoom, pan, rotation, fitMode, preserveTransparency]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        event.stopPropagation();
        onCancel();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onCancel, saving]);

  const clampPan = useCallback(
    (next: Point, zoomValue: number, rotationValue: number): Point => {
      if (!image || stage.width <= 0 || stage.height <= 0) return next;
      const swapped = Math.abs(rotationValue % 180) === 90;
      const baseWidth = swapped ? image.naturalHeight : image.naturalWidth;
      const baseHeight = swapped ? image.naturalWidth : image.naturalHeight;
      const scale = baseScaleFor(image, stage.width, stage.height, rotationValue, fitMode) * zoomValue;
      const boxWidth = baseWidth * scale;
      const boxHeight = baseHeight * scale;
      const maxX = Math.abs(boxWidth - stage.width) / 2;
      const maxY = Math.abs(boxHeight - stage.height) / 2;
      return { x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
    },
    [image, stage, fitMode],
  );

  // Saat bingkai berubah ukuran (rotasi layar / jendela), jaga agar gambar tetap menutupi bingkai.
  useEffect(() => {
    setPan((current) => clampPan(current, zoom, rotation));
  }, [clampPan, zoom, rotation]);

  const changeZoom = (value: number) => {
    setZoom(value);
    setPan((current) => clampPan(current, value, rotation));
  };

  const rotate = (delta: number) => {
    const next = (rotation + delta + 360) % 360;
    setRotation(next);
    setPan((currentPan) => clampPan(currentPan, zoom, next));
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (saving || !image) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: pan };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const next = {
      x: drag.origin.x + (event.clientX - drag.startX),
      y: drag.origin.y + (event.clientY - drag.startY),
    };
    setPan(clampPan(next, zoom, rotation));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
  };

  const confirm = () => {
    if (!image || stage.width <= 0 || stage.height <= 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const pixelScale = Math.min(4, Math.max(1, outputMaxSide / Math.max(stage.width, stage.height)));
      const canvas = document.createElement("canvas");
      paint(canvas, image, stage.width, stage.height, zoom, pan, rotation, pixelScale, fitMode, preserveTransparency);
      const mime = preserveTransparency ? "image/png" : "image/jpeg";
      const extension = preserveTransparency ? "png" : "jpg";
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            setSaving(false);
            setError("Potongan foto gagal dibuat. Coba lagi.");
            return;
          }
          const base = file.name.replace(/\.[^.]+$/, "") || "foto";
          onConfirm(new File([blob], `${base}-potong.${extension}`, { type: mime, lastModified: Date.now() }));
        },
        mime,
        preserveTransparency ? undefined : 0.9,
      );
    } catch (reason) {
      setSaving(false);
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        className="absolute inset-0 h-full w-full cursor-default bg-[rgba(13,24,41,0.72)]"
        onClick={() => {
          if (!saving) onCancel();
        }}
        aria-label="Tutup pemotong foto"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="relative flex max-h-[calc(100dvh_-_2rem)] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-2xl border border-line bg-surface p-4 text-ink shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold text-primary">{kicker}</p>
            <h2 id={`${id}-title`} className="font-display text-lg font-semibold leading-tight">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg p-1.5 text-muted transition-colors hover:bg-canvas-soft hover:text-ink disabled:opacity-40"
            aria-label="Batal memotong foto"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div
          ref={stageRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="relative w-full touch-none select-none overflow-hidden rounded-xl border border-line bg-canvas-soft cursor-grab active:cursor-grabbing"
          style={{
            aspectRatio: String(aspect),
            ...(preserveTransparency
              ? {
                  backgroundColor: "#f8fafc",
                  backgroundImage:
                    "linear-gradient(45deg, rgba(29,53,87,0.08) 25%, transparent 25%), linear-gradient(-45deg, rgba(29,53,87,0.08) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(29,53,87,0.08) 75%), linear-gradient(-45deg, transparent 75%, rgba(29,53,87,0.08) 75%)",
                  backgroundSize: "16px 16px",
                  backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
                }
              : {}),
          }}
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Pratinjau potongan foto" />
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <span className={`absolute inset-y-0 left-1/3 w-px ${preserveTransparency ? "bg-navy/15" : "bg-white/40"}`} />
            <span className={`absolute inset-y-0 left-2/3 w-px ${preserveTransparency ? "bg-navy/15" : "bg-white/40"}`} />
            <span className={`absolute inset-x-0 top-1/3 h-px ${preserveTransparency ? "bg-navy/15" : "bg-white/40"}`} />
            <span className={`absolute inset-x-0 top-2/3 h-px ${preserveTransparency ? "bg-navy/15" : "bg-white/40"}`} />
            <span className={`absolute inset-0 rounded-xl ring-1 ring-inset ${preserveTransparency ? "ring-navy/20" : "ring-white/60"}`} />
          </div>
          {!image && !error ? (
            <div className="absolute inset-0 flex items-center justify-center text-muted">
              <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => rotate(-90)}
            disabled={!image || saving}
            className="rounded-lg border border-line p-2 text-muted transition-colors hover:text-ink disabled:opacity-40"
            aria-label="Putar ke kiri"
            title="Putar ke kiri"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => rotate(90)}
            disabled={!image || saving}
            className="rounded-lg border border-line p-2 text-muted transition-colors hover:text-ink disabled:opacity-40"
            aria-label="Putar ke kanan"
            title="Putar ke kanan"
          >
            <RotateCw className="size-4" aria-hidden="true" />
          </button>
          <label className="flex flex-1 items-center gap-2 text-[11px] font-semibold text-muted">
            <span className="sr-only">Zoom foto</span>
            <input
              type="range"
              min="1"
              max={fitMode === "contain" ? "4" : "3"}
              step="0.01"
              value={zoom}
              onChange={(event) => changeZoom(Number(event.target.value))}
              disabled={!image || saving}
              className="h-1.5 flex-1 cursor-pointer accent-primary disabled:opacity-40"
              aria-label="Zoom foto"
            />
            <span className="w-9 text-right tabular-nums">{Math.round(zoom * 100)}%</span>
          </label>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setRotation(0);
            }}
            disabled={!image || saving}
            className="rounded-lg border border-line px-2 py-2 text-[11px] font-semibold text-muted transition-colors hover:text-ink disabled:opacity-40"
          >
            Reset
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-muted">
          {hint ?? "Geser foto untuk mengatur posisi. Area di dalam bingkai dipakai sebagai warna dan motif 3D."}
        </p>
        {error ? (
          <p role="alert" className="rounded-lg bg-canvas-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-ink transition-colors hover:bg-canvas-soft disabled:opacity-40"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!image || saving || Boolean(error)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-40"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Check className="size-3.5" aria-hidden="true" />}
            Gunakan foto
          </button>
        </div>
      </section>
    </div>
  );
}