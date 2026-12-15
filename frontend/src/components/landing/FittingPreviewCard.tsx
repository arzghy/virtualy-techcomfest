/** Kartu pratinjau Live Try-On AI: bandingkan Foto Asli vs Hasil AI, pilih pakaian UMKM, dan uji unggah foto pribadi. */
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, RotateCcw, Sparkles, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";

type TryOnGarment = {
  id: "royal-shirt" | "navy-jacket" | "sand-tee";
  pillLabel: string;
  name: string;
  store: string;
  hex: string;
  imageSrc: string;
  fitNote: string;
};

const TRYON_GARMENTS: readonly TryOnGarment[] = [
  {
    id: "royal-shirt",
    pillLabel: "Kemeja Royal",
    name: "Kemeja Santai Royal",
    store: "Ruang Kain",
    hex: "#4169e1",
    imageSrc: "/images/landing/tryon-royal-shirt.png",
    fitNote: "AI Match · 98% pas di bahu",
  },
  {
    id: "navy-jacket",
    pillLabel: "Jaket Navy",
    name: "Jaket Denim Navy",
    store: "Atelier Loka",
    hex: "#1d3557",
    imageSrc: "/images/landing/tryon-navy-jacket.png",
    fitNote: "AI Match · Potongan terstruktur",
  },
  {
    id: "sand-tee",
    pillLabel: "Kaos Sand",
    name: "Kaos Katun Sand",
    store: "Sora Studio",
    hex: "#d6c2a5",
    imageSrc: "/images/landing/tryon-sand-tee.png",
    fitNote: "AI Match · Jatuh santai alami",
  },
] as const;

const ORIGINAL_PHOTO_SRC = "/images/landing/tryon-original.png";

export default function FittingPreviewCard({
  dark,
  motionReduced,
}: {
  dark: boolean;
  motionReduced: boolean;
}) {
  const [selectedId, setSelectedId] = useState<TryOnGarment["id"]>("royal-shirt");
  const [compareMode, setCompareMode] = useState<"ai" | "original">("ai");
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [isScanning, setIsScanning] = useState(false);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const selectedGarment =
    TRYON_GARMENTS.find((g) => g.id === selectedId) ?? TRYON_GARMENTS[0];
  const isSaved = Boolean(savedIds[selectedGarment.id]);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedPhotoUrl) {
        URL.revokeObjectURL(uploadedPhotoUrl);
      }
    };
  }, [uploadedPhotoUrl]);

  const triggerScanSweep = () => {
    if (motionReduced) return;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
    }
    setIsScanning(true);
    scanTimerRef.current = window.setTimeout(() => {
      setIsScanning(false);
      scanTimerRef.current = null;
    }, 420);
  };

  const handleSelectGarment = (id: TryOnGarment["id"]) => {
    setSelectedId(id);
    setCompareMode("ai");
    triggerScanSweep();
  };

  const handleCompareChange = (mode: "ai" | "original") => {
    setCompareMode(mode);
    if (mode === "ai") {
      triggerScanSweep();
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const nextUrl = URL.createObjectURL(file);
    setUploadedPhotoUrl(nextUrl);
    setCompareMode("ai");
    triggerScanSweep();
    event.target.value = "";
  };

  const handleResetDemo = () => {
    setUploadedPhotoUrl(null);
    setCompareMode("ai");
    triggerScanSweep();
  };

  const activeImageSrc = uploadedPhotoUrl
    ? uploadedPhotoUrl
    : compareMode === "original"
      ? ORIGINAL_PHOTO_SRC
      : selectedGarment.imageSrc;

  const activeImageAlt = uploadedPhotoUrl
    ? `Pratinjau foto pribadimu siap dicocokkan dengan ${selectedGarment.name}`
    : compareMode === "original"
      ? "Foto pribadi asli sebelum pencocokan pakaian AI Virtualy"
      : `Hasil Live Try-On AI memakai ${selectedGarment.name} dari ${selectedGarment.store}`;

  return (
    <div
      className={`vy-frame-shadow relative overflow-hidden rounded-[24px] border ${
        dark ? "border-white/10 bg-[#14171f]" : "border-[#d7e6ec] bg-white"
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Unggah foto pribadi untuk pratinjau try-on"
      />

      <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#eef3f6]">
        <AnimatePresence mode="wait">
          <motion.img
            key={activeImageSrc}
            src={activeImageSrc}
            alt={activeImageAlt}
            initial={motionReduced ? false : { opacity: 0.35, scale: 1.01 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={motionReduced ? undefined : { opacity: 0.35 }}
            transition={{
              duration: motionReduced ? 0 : 0.24,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="block size-full object-cover object-top"
          />
        </AnimatePresence>

        {/* AI Match Scan Sweep */}
        {isScanning && !motionReduced && (
          <motion.div
            aria-hidden="true"
            initial={{ top: "-6%" }}
            animate={{ top: "106%" }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute inset-x-0 z-10 h-14 bg-gradient-to-b from-transparent via-[#8fcdf3]/45 to-transparent"
          >
            <div className="h-[2px] w-full bg-[#4169e1]/80 shadow-[0_0_12px_rgba(65,105,225,0.65)]" />
          </motion.div>
        )}

        {/* Top Floating Controls */}
        <div className="absolute inset-x-3.5 top-3.5 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-5 sm:top-5">
          {uploadedPhotoUrl ? (
            <div
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11.5px] font-semibold shadow-sm backdrop-blur-md ${
                dark
                  ? "border-white/15 bg-[#0d1016]/85 text-white"
                  : "border-[#d7e6ec] bg-white/95 text-[#1d3557]"
              }`}
            >
              <Sparkles className="size-3.5 text-[#4169e1]" aria-hidden="true" />
              <span>Foto Pribadimu</span>
              <button
                type="button"
                onClick={handleResetDemo}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                  dark
                    ? "bg-[#222733] text-[#8fcdf3] hover:bg-[#2d3546]"
                    : "bg-[#cfeff2]/75 text-[#3257d0] hover:bg-[#cfeff2]"
                }`}
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Reset demo</span>
              </button>
            </div>
          ) : (
            <div
              role="group"
              aria-label="Bandingkan foto asli dan hasil try-on AI"
              className={`relative grid w-[158px] grid-cols-2 rounded-full border p-1 shadow-sm backdrop-blur-md sm:w-[178px] ${
                dark
                  ? "border-white/15 bg-[#0d1016]/85"
                  : "border-[#d7e6ec] bg-white/90"
              }`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute bottom-1 left-1 top-1 w-[calc(50%-4px)] rounded-full bg-[#4169e1] shadow-sm ${
                  motionReduced ? "" : "transition-transform duration-200"
                }`}
                style={{
                  transform: `translateX(${compareMode === "ai" ? 100 : 0}%)`,
                  transitionTimingFunction: "var(--ease-out)",
                }}
              />
              <button
                type="button"
                onClick={() => handleCompareChange("original")}
                aria-pressed={compareMode === "original"}
                className={`relative z-10 min-h-[30px] rounded-full px-2 text-[11.5px] font-semibold transition-colors ${
                  compareMode === "original"
                    ? "text-white"
                    : dark
                      ? "text-white/80 hover:text-white"
                      : "text-[#1d3557]/80 hover:text-[#1d3557]"
                }`}
              >
                Foto Asli
              </button>
              <button
                type="button"
                onClick={() => handleCompareChange("ai")}
                aria-pressed={compareMode === "ai"}
                className={`relative z-10 min-h-[30px] rounded-full px-2 text-[11.5px] font-semibold transition-colors ${
                  compareMode === "ai"
                    ? "text-white"
                    : dark
                      ? "text-white/80 hover:text-white"
                      : "text-[#1d3557]/80 hover:text-[#1d3557]"
                }`}
              >
                Hasil AI
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`vy-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold shadow-sm backdrop-blur-md sm:px-3.5 ${
              dark
                ? "border-white/15 bg-[#0d1016]/85 text-[#8fcdf3] hover:border-[#6fa8e8]"
                : "border-[#d7e6ec] bg-white/95 text-[#1d3557] hover:border-[#4169e1]"
            }`}
          >
            <Upload className="size-3.5 text-[#4169e1]" aria-hidden="true" />
            <span>Unggah foto</span>
          </button>
        </div>

        {/* Bottom Floating Glass Dock */}
        <div
          className={`absolute inset-x-3.5 bottom-3.5 z-20 rounded-[16px] border p-3.5 shadow-md backdrop-blur-md sm:inset-x-5 sm:bottom-5 sm:p-4 ${
            dark
              ? "border-white/10 bg-[#0d1016]/90 text-white"
              : "border-[#d7e6ec] bg-white/95 text-[#1d3557]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p
                className={`text-[10px] font-semibold uppercase tracking-[0.08em] ${
                  dark ? "text-[#8fcdf3]" : "text-[#3257d0]"
                }`}
              >
                {uploadedPhotoUrl
                  ? "Foto siap dicocokkan · Masuk untuk proses AI"
                  : selectedGarment.fitNote}
              </p>
              <p aria-live="polite" className="mt-0.5 truncate text-[13px] font-semibold">
                {selectedGarment.name} ·{" "}
                <span className={dark ? "text-[#b8c9da]" : "text-[#485c73]"}>
                  {selectedGarment.store}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                setSavedIds((prev) => ({
                  ...prev,
                  [selectedGarment.id]: !prev[selectedGarment.id],
                }))
              }
              aria-pressed={isSaved}
              className={`vy-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border px-3 text-[11.5px] font-semibold ${
                isSaved
                  ? "border-[#4169e1] bg-[#4169e1] text-white"
                  : dark
                    ? "border-white/15 bg-[#222733] text-[#8fcdf3] hover:border-[#8fcdf3]"
                    : "border-[#cde0e6] bg-[#f8fcfd] text-[#1d3557] hover:border-[#4169e1]"
              }`}
            >
              {isSaved && <Check className="size-3.5" aria-hidden="true" />}
              <span>{isSaved ? "Tersimpan" : "Simpan gaya"}</span>
            </button>
          </div>

          <div
            role="group"
            aria-label="Pilih pakaian UMKM untuk dicoba pada foto"
            className="mt-3 grid grid-cols-3 gap-1.5 sm:gap-2"
          >
            {TRYON_GARMENTS.map((garment) => {
              const active = garment.id === selectedGarment.id;
              return (
                <button
                  key={garment.id}
                  type="button"
                  onClick={() => handleSelectGarment(garment.id)}
                  aria-pressed={active}
                  className={`vy-btn inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[11px] border px-1.5 text-[10.5px] font-semibold transition-colors sm:gap-2 sm:px-2.5 sm:text-[11.5px] ${
                    active
                      ? "border-[#4169e1] bg-[#4169e1] text-white shadow-sm"
                      : dark
                        ? "border-white/15 bg-[#181c24] text-white/85 hover:border-[#6fa8e8]"
                        : "border-[#d7e6ec] bg-[#f8fcfd] text-[#1d3557] hover:border-[#4169e1]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-3 shrink-0 rounded-full border ${
                      active ? "border-white/80" : "border-[#1d3557]/20"
                    }`}
                    style={{ backgroundColor: garment.hex }}
                  />
                  <span className="truncate">{garment.pillLabel}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
