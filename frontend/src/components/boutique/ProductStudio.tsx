"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { HelpCircle, Upload, X } from "lucide-react";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { STUDIO_TOUR_KEY, STUDIO_TOUR_STEPS } from "@/components/tour/panel-tour-steps";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { useTheme } from "@/components/theme-provider";
import { ImageCropper } from "@/components/ui/ImageCropper";
import { prepareImageFile, uploadImage } from "@/lib/upload-image";
import {
  extractGarmentImage,
  type GarmentExtractionMode,
  type GarmentExtractionResult,
} from "@/utils/imageColorPattern";
import {
  CATEGORY_BY_ID,
  GARMENT_CATEGORIES,
  describeColor,
  finalPrice,
  formatRupiah,
  type BoutiqueProduct,
  type GarmentAppearance,
  type GarmentCategoryId,
} from "@/store3d/catalog";
import { GarmentPreview } from "./GarmentPreview";

interface ProductStudioProps {
  open: boolean;
  onClose: () => void;
  onDisplay: (product: Omit<BoutiqueProduct, "id" | "isSample">) => Promise<void>;
}

const ALLOWED_PRODUCT_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024;

function parseProductSizes(raw: string): { sizes: string[]; error?: string } {
  const seen = new Set<string>();
  const sizes: string[] = [];
  for (const part of raw.split(",")) {
    const label = part.trim();
    if (!label) continue;
    if (label.length > 20) {
      return { sizes: [], error: "Setiap label ukuran maksimal 20 karakter." };
    }
    if (!seen.has(label)) {
      seen.add(label);
      sizes.push(label);
    }
  }
  if (sizes.length === 0) {
    return { sizes: [], error: "Ukuran produk wajib diisi, misalnya S, M, L." };
  }
  if (sizes.length > 30) {
    return { sizes: [], error: "Maksimal 30 ukuran per produk." };
  }
  return { sizes };
}

export function ProductStudio({ open, onClose, onDisplay }: ProductStudioProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const sizesRef = useRef<HTMLInputElement>(null);
  const { resolvedTheme, reducedMotion } = useTheme();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GarmentCategoryId>("kaos_pendek");
  const [price, setPrice] = useState("250000");
  const [stock, setStock] = useState("1");
  const [sizes, setSizes] = useState("");
  const [discount, setDiscount] = useState("0");
  const [file, setFile] = useState<File | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<GarmentExtractionMode>("auto");
  const [patternRepeat, setPatternRepeat] = useState(2);
  const [extraction, setExtraction] = useState<GarmentExtractionResult | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tour = useSpotlightTour({
    storageKey: STUDIO_TOUR_KEY,
    steps: STUDIO_TOUR_STEPS,
    activeAllowed: open,
    autoStart: true,
    autoStartDelayMs: 360,
    blocked: saving || extracting || Boolean(cropFile),
    syncDeps: [open, Boolean(previewUrl), Boolean(extraction)],
  });

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Saat pemotong foto atau panduan terbuka, Escape tidak menutup panel produk.
      if (event.key === "Escape" && !saving && !cropFile && !tour.open) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, saving, cropFile, tour.open]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file) {
      setExtraction(null);
      setExtracting(false);
      return;
    }
    let active = true;
    setExtracting(true);
    setError(null);
    void extractGarmentImage(file, mode)
      .then((result) => {
        if (!active) return;
        setExtraction(result);
        setExtracting(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setExtraction(null);
        setExtracting(false);
        setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, [file, mode]);

  // Warna & motif 3D seluruhnya dibaca dari foto; tidak ada input warna manual.
  const appearance = useMemo<GarmentAppearance>(() => {
    const definition = CATEGORY_BY_ID[category];
    if (!extraction) {
      return {
        primaryColor: definition.sampleColor,
        secondaryColor: definition.sampleSecondaryColor,
        textureMode: "plain",
        patternTexture: null,
        patternRepeat,
      };
    }
    return {
      primaryColor: extraction.primaryColor,
      secondaryColor: extraction.secondaryColor,
      textureMode: extraction.textureMode,
      patternTexture: extraction.patternTexture,
      patternRepeat,
    };
  }, [category, extraction, patternRepeat]);

  if (!open) return null;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (saving || extracting) return;
    if (!name.trim()) {
      setError("Nama produk belum diisi. Masukkan nama sebelum memajang produk.");
      nameRef.current?.focus();
      return;
    }
    if (!extraction || !file) {
      setError("Foto produk wajib diunggah. Pilih foto dan tunggu ekstraksi warna selesai sebelum memajang produk.");
      return;
    }
    const numericPrice = Number(price);
    const numericStock = Number(stock);
    const numericDiscount = Number(discount || "0");
    if (!Number.isFinite(numericPrice) || numericPrice <= 0 || !Number.isInteger(numericStock) || numericStock < 0) {
      setError("Harga (lebih dari 0) dan stok harus berupa angka yang valid.");
      return;
    }
    const parsedSizes = parseProductSizes(sizes);
    if (parsedSizes.error) {
      setError(parsedSizes.error);
      sizesRef.current?.focus();
      return;
    }
    if (!Number.isFinite(numericDiscount) || numericDiscount < 0 || numericDiscount > 99) {
      setError("Diskon harus antara 0 dan 99 persen.");
      return;
    }
    setSaving(true);
    try {
      // Foto asli diunggah ke Storage; warna & motif 3D sudah diekstrak dari foto ini.
      const imageUrl = await uploadImage("product-photos", await prepareImageFile(file));
      await onDisplay({
        name: name.trim(),
        category,
        price: numericPrice,
        stock: numericStock,
        sizes: parsedSizes.sizes.join(", "),
        discountPercent: numericDiscount,
        colorName: describeColor(extraction.primaryColor),
        imageUrl,
        appearance,
      });
      setName("");
      setSizes("");
      setFile(null);
      setSourceFile(null);
      setExtraction(null);
      setDiscount("0");
      onClose();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="studio-overlay">
      <button className="studio-backdrop" type="button" onClick={onClose} disabled={saving} aria-label="Tutup panel produk" />
      <section className="studio-panel" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <header className="studio-header">
          <div>
            <p className="studio-kicker">Meja kerja produk</p>
            <h2 id={`${id}-title`}>Dari foto ke rak butik</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="icon-button"
              onClick={tour.restart}
              disabled={saving}
              aria-label="Panduan tambah produk"
              title="Panduan tambah produk"
            >
              <HelpCircle aria-hidden="true" />
            </button>
            <button type="button" className="icon-button" onClick={onClose} disabled={saving} aria-label="Tutup">
              <X aria-hidden="true" />
            </button>
          </div>
        </header>

        <form className="studio-form" onSubmit={submit}>
          <div data-tour="studio-details" className="studio-fields">
            <label data-tour="studio-upload" className="upload-field field--full">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => {
                  const selected = event.target.files?.[0] ?? null;
                  event.target.value = "";
                  if (!selected) return;
                  if (!ALLOWED_PRODUCT_IMAGE_TYPES.has(selected.type)) {
                    setError("Format foto harus JPEG, PNG, atau WebP.");
                    return;
                  }
                  if (selected.size > MAX_PRODUCT_IMAGE_BYTES) {
                    setError("Ukuran foto maksimal 10 MiB.");
                    return;
                  }
                  setError(null);
                  setSourceFile(selected);
                  setCropFile(selected);
                }}
              />
              <Upload aria-hidden="true" />
              <span>{file ? file.name : "Unggah foto produk (wajib)"}</span>
              <small>Foto bisa dipotong dulu · JPEG, PNG, atau WebP · maksimum 10 MiB</small>
            </label>
            {previewUrl ? (
              <div className="upload-preview field--full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="Pratinjau foto produk" />
                <span>{file?.name}</span>
                <button
                  type="button"
                  className="upload-preview-change"
                  onClick={() => setCropFile(sourceFile ?? file)}
                  disabled={!file || saving}
                >
                  Potong ulang
                </button>
              </div>
            ) : null}
            <label className="field field--full">
              <span>Nama produk</span>
              <input ref={nameRef} value={name} onChange={(event) => setName(event.target.value)} required maxLength={80} />
            </label>
            <label className="field">
              <span>Kategori</span>
              <select value={category} onChange={(event) => setCategory(event.target.value as GarmentCategoryId)}>
                {GARMENT_CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Harga (Rp)</span>
              <input type="number" min="0" step="1000" value={price} onChange={(event) => setPrice(event.target.value)} required />
            </label>
            <label className="field">
              <span>Stok</span>
              <input type="number" min="0" step="1" value={stock} onChange={(event) => setStock(event.target.value)} required />
            </label>
            <label className="field">
              <span>Ukuran (wajib)</span>
              <input
                ref={sizesRef}
                value={sizes}
                onChange={(event) => setSizes(event.target.value)}
                required
                maxLength={60}
                placeholder={category === "sepatu" ? "Mis. 38, 39, 40" : "Mis. S, M, L"}
              />
            </label>
            <label className="field">
              <span>Diskon (%)</span>
              <input
                type="number"
                min="0"
                max="99"
                step="1"
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
            </label>
            <div className="field field--full">
              <span>Harga setelah diskon</span>
              <p className="studio-final-price">
                {Number(discount) > 0 && Number(price) > 0 ? (
                  <>
                    <s>{formatRupiah(Number(price))}</s>
                    <strong>{formatRupiah(finalPrice({ price: Number(price), discountPercent: Number(discount) }))}</strong>
                  </>
                ) : (
                  <strong>{formatRupiah(Number(price) || 0)}</strong>
                )}
              </p>
            </div>
            <label className="field">
              <span>Mode tekstur</span>
              <select value={mode} onChange={(event) => setMode(event.target.value as GarmentExtractionMode)}>
                <option value="auto">Deteksi otomatis</option>
                <option value="plain">Polos</option>
                <option value="pattern">Motif berulang</option>
                <option value="front">Sablon depan</option>
              </select>
            </label>
            <label className="field">
              <span>Skala motif: {patternRepeat}×</span>
              <input
                className="range-input"
                type="range"
                min="1"
                max="5"
                step="0.5"
                value={patternRepeat}
                onChange={(event) => setPatternRepeat(Number(event.target.value))}
              />
            </label>
          </div>

          <div data-tour="studio-preview" className="studio-preview-block">
            <div className="studio-preview-heading">
              <span>Pratinjau langsung</span>
              {extraction ? (
                <span className="color-swatches" aria-label={`Warna ${extraction.primaryColor} dan ${extraction.secondaryColor}`}>
                  <i style={{ backgroundColor: extraction.primaryColor }} />
                  <i style={{ backgroundColor: extraction.secondaryColor }} />
                </span>
              ) : null}
            </div>
            <GarmentPreview
              category={category}
              appearance={appearance}
              theme={resolvedTheme}
              reducedMotion={reducedMotion}
            />
            <p className="processing-note">
              {extracting
                ? "Mengisolasi latar dan membaca warna kain…"
                : extraction
                  ? `${extraction.textureMode === "plain" ? "Warna polos" : extraction.textureMode === "pattern" ? "Motif berulang" : "Sablon depan"} · diproses lokal dengan Canvas`
                  : "Pratinjau memakai warna contoh hingga foto diproses."}
            </p>
          </div>

          {error ? <p className="studio-error" role="alert">{error}</p> : null}
          <button className="primary-button studio-submit" type="submit" disabled={saving || extracting || !extraction}>
            {saving ? "Memajang produk…" : "Pajang di toko virtual"}
          </button>
        </form>
      </section>
      </div>

      {cropFile ? (
        <ImageCropper
          file={cropFile}
          aspect={4 / 3}
          kicker="Potong foto produk"
          title="Potong foto produk"
          hint="Geser dan zoom foto agar produk pas di bingkai 4:3. Area ini dipakai untuk warna & motif 3D sekaligus foto di panel detail."
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => {
            setCropFile(null);
            setFile(cropped);
          }}
        />
      ) : null}

      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={STUDIO_TOUR_STEPS.length}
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
