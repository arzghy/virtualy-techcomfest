"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CameraOff,
  Check,
  ImageDown,
  ImagePlus,
  Shirt,
  ShoppingBasket,
  Sparkles,
  SwitchCamera,
  X,
} from "lucide-react";
import { CATEGORY_BY_ID, finalPrice, formatRupiah, type BoutiqueProduct } from "@/store3d/catalog";
import { markFittingRoomReturn } from "@/store3d/storage";
import { SLOT_LABEL, TRY_ON_SLOTS, slotForCategory, type TryOnSlot } from "@/fitting/TryOnEngine";
import { buildTryOnHref, garmentReference, type WornState } from "./tryon-utils";

type CameraStatus = "idle" | "requesting" | "active" | "error";
type Facing = "user" | "environment";

export interface CameraFittingRoomHandle {
  handleCameraAction: (op?: "on" | "off" | "flip") => void;
  stopCamera: () => void;
  takeHdPhoto: () => Promise<void>;
  download: () => void;
}

/**
 * Ruang coba kamera cermin langsung: pratinjau kamera perangkat dengan daftar
 * pakaian dari keranjang serta tombol Foto HD (OpenAI) atau simpan snapshot.
 */
export const CameraFittingRoom = forwardRef<
  CameraFittingRoomHandle,
  {
    storeName: string;
    storeSlug: string;
    storeId?: string;
    visitHref: string;
    cartGroups: { product: BoutiqueProduct; quantity: number }[];
    cartItems: BoutiqueProduct[];
    worn: WornState;
    hdConfigured: boolean | null;
    autoCameraOp?: "on" | "flip" | null;
    onAutoCameraHandled?: () => void;
    onToggleWear: (product: BoutiqueProduct) => void;
    onRemoveSlot: (slot: TryOnSlot) => void;
  }
>(function CameraFittingRoom(
  {
    storeName,
    storeSlug,
    storeId,
    visitHref,
    cartGroups,
    cartItems,
    worn,
    hdConfigured,
    autoCameraOp,
    onAutoCameraHandled,
    onToggleWear,
    onRemoveSlot,
  },
  ref,
) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestRef = useRef(0);
  const hdRequestRef = useRef(0);
  const wornRef = useRef(worn);
  wornRef.current = worn;

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facing, setFacing] = useState<Facing>("user");
  const [hdBusy, setHdBusy] = useState(false);
  const [hdError, setHdError] = useState<string | null>(null);
  const [hdResult, setHdResult] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      cameraRequestRef.current += 1;
      hdRequestRef.current += 1;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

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

  const startCamera = useCallback(async (facingMode: Facing) => {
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
  }, []);

  const flipCamera = useCallback(() => {
    const next: Facing = facing === "user" ? "environment" : "user";
    setFacing(next);
    setHdResult(null);
    if (cameraStatus === "active" || cameraStatus === "requesting") {
      void startCamera(next);
    }
  }, [facing, cameraStatus, startCamera]);

  useEffect(() => {
    if (!autoCameraOp) return;
    if (autoCameraOp === "flip") {
      setFacing("environment");
      void startCamera("environment");
    } else {
      void startCamera(facing);
    }
    onAutoCameraHandled?.();
  }, [autoCameraOp, facing, onAutoCameraHandled, startCamera]);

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

  const takeSnapshot = useCallback(() => {
    const url = capturePersonFrame();
    if (!url) return;
    const link = document.createElement("a");
    link.href = url;
    link.download = `tryon-${storeName}-${Date.now()}.png`;
    link.click();
  }, [storeName, capturePersonFrame]);

  useImperativeHandle(
    ref,
    () => ({
      handleCameraAction: (op) => {
        if (op === "off") stopCamera();
        else if (op === "flip") flipCamera();
        else void startCamera(facing);
      },
      stopCamera,
      takeHdPhoto,
      download: () => {
        if (hdResult) downloadHdResult();
        else takeSnapshot();
      },
    }),
    [downloadHdResult, facing, flipCamera, hdResult, startCamera, stopCamera, takeHdPhoto, takeSnapshot],
  );

  const wornProducts = TRY_ON_SLOTS.flatMap((slot) => {
    const product = cartGroups.find(({ product: item }) => item.id === worn[slot])?.product;
    return product ? [{ slot, product }] : [];
  });

  const statusText = hdBusy
    ? "Memproses Foto HD…"
    : cameraStatus === "active"
      ? "Kamera aktif"
      : cameraStatus === "requesting"
        ? "Menunggu izin…"
        : cameraStatus === "error"
          ? "Kamera bermasalah"
          : "Siap dinyalakan";

  const statusDotClass = hdBusy
    ? "bg-sky animate-pulse"
    : cameraStatus === "active"
      ? "bg-emerald-500"
      : cameraStatus === "requesting"
        ? "bg-cornflower animate-pulse"
        : cameraStatus === "error"
          ? "bg-danger"
          : "bg-muted/60";

  return (
    <div className="mx-auto grid w-full max-w-[1360px] gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start xl:gap-8">
      {/* Panggung cermin kamera (utama / kiri desktop, teratas di ponsel) */}
      <section
        data-tour="tryon-stage"
        aria-label="Layar kamera ruang coba"
        className="min-w-0 rounded-2xl border border-line bg-surface p-3.5 shadow-[0_14px_38px_rgba(29,53,87,0.06)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.28)] sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-brand text-lg font-bold tracking-tight text-ink sm:text-xl">Cermin kamera</h2>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-canvas-soft px-3 py-1 text-xs font-medium text-ink">
            <span className={`size-2 rounded-full ${statusDotClass}`} aria-hidden="true" />
            {statusText}
          </span>
        </div>

        <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-line bg-[#0D1829] sm:aspect-[4/3] lg:aspect-[16/10]">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            className={`size-full object-cover ${facing === "environment" ? "" : "-scale-x-100"}`}
            aria-label="Pratinjau kamera Anda"
          />

          {cameraStatus === "active" && wornProducts.length > 0 && !hdResult ? (
            <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">
              {wornProducts.map(({ slot, product }) => (
                <span
                  key={slot}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-navy/80 py-1 pl-2 pr-1.5 text-xs font-medium text-white backdrop-blur-md"
                >
                  <i className="size-3 rounded-full border border-white/40" style={{ backgroundColor: product.appearance.primaryColor }} />
                  <span className="max-w-[160px] truncate">{product.name}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(slot)}
                    className="grid size-5 place-items-center rounded-full text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                    aria-label={`Lepas ${product.name}`}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {hdBusy ? (
            <div className="tryon-camera__tracker">Memproses Foto HD di OpenAI… bisa memakan 10–30 detik.</div>
          ) : null}

          {hdResult ? (
            <div className="absolute inset-0 flex flex-col bg-[#0D1829]">
              {/* Hasil OpenAI sudah berorientasi final — jangan di-mirror lagi. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hdResult} alt="Hasil try-on Foto HD" className="min-h-0 w-full flex-1 object-contain" />
              <div className="grid grid-cols-2 gap-2.5 border-t border-white/15 bg-navy/90 p-3 backdrop-blur-md sm:flex sm:justify-center sm:gap-3">
                <button
                  type="button"
                  onClick={downloadHdResult}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-hover sm:text-sm"
                >
                  <ImageDown className="size-4" aria-hidden="true" />
                  Unduh PNG
                </button>
                <button
                  type="button"
                  onClick={() => setHdResult(null)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/20 sm:text-sm"
                >
                  <X className="size-4" aria-hidden="true" />
                  Kembali ke cermin
                </button>
              </div>
            </div>
          ) : null}

          {cameraStatus !== "active" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_22%,rgba(65,105,225,0.26),#0D1829_72%)] px-6 text-center text-white">
              <span className="mb-4 grid size-14 place-items-center rounded-2xl border border-white/15 bg-white/10 text-sky shadow-inner">
                {cameraStatus === "error" ? (
                  <CameraOff className="size-7" strokeWidth={1.6} aria-hidden="true" />
                ) : (
                  <Camera className="size-7" strokeWidth={1.6} aria-hidden="true" />
                )}
              </span>
              <h3 className="font-brand text-xl font-bold tracking-tight sm:text-2xl">
                {cameraStatus === "requesting"
                  ? "Meminta izin kamera…"
                  : cameraStatus === "error"
                    ? "Kamera tidak dapat dibuka"
                    : "Nyalakan cermin kamera"}
              </h3>
              <p className="mt-2 max-w-md text-xs leading-relaxed text-white/75 sm:text-sm">
                Posisikan diri di tengah bingkai dan pilih pakaian dari panel koleksi untuk melihat kecocokan gaya secara langsung.
              </p>
              <button
                type="button"
                onClick={() => void startCamera(facing)}
                disabled={cameraStatus === "requesting"}
                className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(65,105,225,0.42)] transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky disabled:cursor-wait disabled:opacity-60"
              >
                <Camera className="size-4" strokeWidth={1.8} aria-hidden="true" />
                {cameraStatus === "requesting"
                  ? "Menunggu izin…"
                  : cameraStatus === "error"
                    ? "Coba lagi"
                    : "Nyalakan kamera"}
              </button>
            </div>
          ) : null}
        </div>

        {cameraError ? (
          <p className="mt-3 rounded-xl border border-danger/40 bg-canvas-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger sm:text-sm" role="alert">
            {cameraError}
          </p>
        ) : null}
        {hdError ? (
          <p className="mt-3 rounded-xl border border-danger/40 bg-canvas-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger sm:text-sm" role="alert">
            {hdError}
          </p>
        ) : null}

        {/* Kontrol kamera responsif: rapi 2x2 di mobile, seimbang satu baris di tablet/desktop */}
        <div className="mt-3.5 space-y-2.5">
          {cameraStatus === "active" ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <button
                  type="button"
                  onClick={flipCamera}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-canvas-soft px-3.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary sm:text-sm"
                >
                  <SwitchCamera className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  <span>Ganti kamera</span>
                </button>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-navy px-3.5 text-xs font-semibold text-white transition-colors hover:bg-navy/90 dark:border-white/15 dark:bg-white/15 dark:hover:bg-white/25 sm:text-sm"
                >
                  <CameraOff className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  <span>Matikan</span>
                </button>
              </div>

              <div className={`grid gap-2.5 sm:flex sm:items-center ${hdConfigured ? "grid-cols-2" : "grid-cols-1"}`}>
                <button
                  type="button"
                  onClick={takeSnapshot}
                  className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold transition-colors sm:text-sm ${
                    hdConfigured
                      ? "border border-line bg-canvas-soft text-ink hover:border-primary/50 hover:text-primary"
                      : "bg-primary text-white shadow-[0_6px_18px_rgba(65,105,225,0.3)] hover:bg-primary-hover"
                  }`}
                >
                  <ImageDown className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  <span>Simpan foto</span>
                </button>
                {hdConfigured ? (
                  <button
                    type="button"
                    onClick={() => void takeHdPhoto()}
                    disabled={hdBusy || wornProducts.length === 0}
                    title={
                      wornProducts.length === 0
                        ? "Pilih minimal satu pakaian dari keranjang dulu"
                        : "Foto try-on realistis via OpenAI — satu frame dikirim ke server"
                    }
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.3)] transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none sm:text-sm"
                  >
                    <Sparkles className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                    <span>{hdBusy ? "Memproses…" : "Foto HD"}</span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <p className="text-xs leading-relaxed text-muted">
            {hdConfigured === false
              ? "Video cermin diproses 100% di perangkat Anda dan tidak pernah direkam. Foto HD aktif setelah OPENAI_API_KEY dipasang di server."
              : "Pratinjau kamera berjalan lokal di perangkat Anda. Satu frame hanya dikirim ke OpenAI saat Anda menekan Foto HD."}
          </p>
        </div>
      </section>

      {/* Panel pilihan pakaian di keranjang */}
      <aside
        data-tour="tryon-picker"
        aria-label="Daftar produk di keranjang"
        className="flex min-w-0 flex-col rounded-2xl border border-line bg-surface p-4 shadow-[0_14px_38px_rgba(29,53,87,0.05)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.24)] sm:p-5 lg:max-h-[calc(100dvh-196px)]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3.5">
          <div>
            <h2 className="font-brand text-lg font-bold tracking-tight text-ink">Koleksi di keranjang</h2>
            <p className="mt-0.5 text-xs text-muted">Klik pakaian untuk mencoba di cermin.</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-ice/70 px-3 py-1 text-xs font-semibold text-navy dark:bg-primary/20 dark:text-sky tabular-nums">
            <ShoppingBasket className="size-3.5" aria-hidden="true" />
            {cartItems.length}
          </span>
        </div>

        {/* Status 3 slot outfit */}
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          {TRY_ON_SLOTS.map((slot) => {
            const active = cartGroups.find(({ product }) => product.id === worn[slot])?.product;
            return (
              <div
                key={slot}
                className={`rounded-lg border px-2 py-1.5 ${
                  active ? "border-primary/60 bg-ice/35 dark:bg-primary/15" : "border-dashed border-line bg-canvas-soft"
                }`}
              >
                <span className="block text-[10px] font-medium text-muted">{SLOT_LABEL[slot]}</span>
                <span className={`block truncate text-xs font-semibold ${active ? "text-ink" : "text-muted/70"}`}>
                  {active ? active.name : "Kosong"}
                </span>
              </div>
            );
          })}
        </div>

        {cartGroups.length === 0 ? (
          <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-canvas-soft px-4 py-10 text-center">
            <span className="mb-3 grid size-11 place-items-center rounded-xl bg-ice/80 text-primary dark:bg-primary/20 dark:text-sky">
              <ShoppingBasket className="size-5" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <h3 className="text-sm font-semibold text-ink">Keranjang masih kosong</h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
              Ambil pakaian di toko 3D terlebih dulu, atau coba langsung seluruh koleksi toko lewat Mode Foto.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Link
                href={visitHref}
                onClick={() => markFittingRoomReturn(storeSlug)}
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 text-xs font-semibold text-white transition-colors hover:bg-primary-hover"
              >
                Ambil pakaian di toko
              </Link>
              <Link
                href={buildTryOnHref(storeSlug, "photo", { storeId })}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary"
              >
                <ImagePlus className="size-3.5" aria-hidden="true" />
                Mode Foto
              </Link>
            </div>
          </div>
        ) : (
          <ul className="mt-4 grid min-h-0 flex-1 gap-2.5 overflow-y-auto pr-0.5">
            {cartGroups.map(({ product, quantity }) => {
              const slot = slotForCategory(product.category);
              const isWorn = worn[slot] === product.id;
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => onToggleWear(product)}
                    aria-pressed={isWorn}
                    className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-[border-color,background-color,box-shadow] ${
                      isWorn
                        ? "border-primary bg-ice/30 shadow-[inset_3px_0_0_var(--color-primary)] dark:bg-primary/15"
                        : "border-line bg-canvas hover:border-cornflower hover:bg-canvas-soft"
                    }`}
                  >
                    {product.imageUrl?.startsWith("https://") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.imageUrl}
                        alt=""
                        className="size-12 shrink-0 rounded-lg border border-line object-cover bg-canvas-soft"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        className="grid size-12 shrink-0 place-items-center rounded-lg border border-black/10 text-white/95"
                        style={{ backgroundColor: product.appearance.primaryColor }}
                        aria-hidden="true"
                      >
                        <Shirt className="size-5" strokeWidth={1.6} />
                      </span>
                    )}

                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">{product.name}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted">
                        {SLOT_LABEL[slot]} · {CATEGORY_BY_ID[product.category].shortLabel}
                        {product.sizes ? ` · ${product.sizes}` : ""}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold text-primary tabular-nums">
                        {formatRupiah(finalPrice(product))} <span className="font-normal text-muted">×{quantity}</span>
                      </span>
                    </span>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                        isWorn
                          ? "bg-primary text-white"
                          : "border border-line bg-canvas-soft text-muted"
                      }`}
                    >
                      {isWorn ? (
                        <>
                          <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
                          Dipakai
                        </>
                      ) : (
                        "Coba"
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
});
