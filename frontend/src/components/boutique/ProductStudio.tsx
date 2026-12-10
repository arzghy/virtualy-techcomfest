"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Upload, X } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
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

export function ProductStudio({ open, onClose, onDisplay }: ProductStudioProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const { resolvedTheme, reducedMotion } = useTheme();
  const [name, setName] = useState("");
  const [category, setCategory] = useState<GarmentCategoryId>("kaos_pendek");
  const [price, setPrice] = useState("250000");
  const [stock, setStock] = useState("1");
  const [sizes, setSizes] = useState("S, M, L");
  const [discount, setDiscount] = useState("0");
  const [colorName, setColorName] = useState("");
  const [colorNameEdited, setColorNameEdited] = useState(false);
  const [colorOverride, setColorOverride] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<GarmentExtractionMode>("auto");
  const [patternRepeat, setPatternRepeat] = useState(2);
  const [extraction, setExtraction] = useState<GarmentExtractionResult | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose, saving]);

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

  // Warna terisi otomatis dari foto; koreksi manual pengguna tidak ditimpa.
  useEffect(() => {
    setColorOverride(null);
    if (extraction && !colorNameEdited) setColorName(describeColor(extraction.primaryColor));
  }, [extraction, colorNameEdited]);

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
      primaryColor: colorOverride ?? extraction.primaryColor,
      secondaryColor: extraction.secondaryColor,
      textureMode: extraction.textureMode,
      patternTexture: extraction.patternTexture,
      patternRepeat,
    };
  }, [category, extraction, patternRepeat, colorOverride]);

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
    if (!extraction) {
      setError("Pilih foto dan tunggu ekstraksi warna selesai sebelum memajang produk.");
      return;
    }
    const numericPrice = Number(price);
    const numericStock = Number(stock);
    const numericDiscount = Number(discount || "0");
    if (!Number.isFinite(numericPrice) || numericPrice < 0 || !Number.isInteger(numericStock) || numericStock < 0) {
      setError("Harga dan stok harus berupa angka yang valid.");
      return;
    }
    if (!Number.isFinite(numericDiscount) || numericDiscount < 0 || numericDiscount > 99) {
      setError("Diskon harus antara 0 dan 99 persen.");
      return;
    }
    setSaving(true);
    try {
      await onDisplay({
        name: name.trim(),
        category,
        price: numericPrice,
        stock: numericStock,
        sizes: sizes.trim() || "Satu ukuran",
        discountPercent: numericDiscount,
        colorName: colorName.trim() || describeColor(appearance.primaryColor),
        appearance,
      });
      setName("");
      setFile(null);
      setExtraction(null);
      setDiscount("0");
      setColorName("");
      setColorNameEdited(false);
      onClose();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="studio-overlay">
      <button className="studio-backdrop" type="button" onClick={onClose} disabled={saving} aria-label="Tutup panel produk" />
      <section className="studio-panel" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
        <header className="studio-header">
          <div>
            <p className="studio-kicker">Meja kerja produk</p>
            <h2 id={`${id}-title`}>Dari foto ke rak butik</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} disabled={saving} aria-label="Tutup">
            <X aria-hidden="true" />
          </button>
        </header>

        <form className="studio-form" onSubmit={submit}>
          <div className="studio-fields">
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
              <span>Ukuran</span>
              <input value={sizes} onChange={(event) => setSizes(event.target.value)} maxLength={60} />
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
              <span>Warna</span>
              <input
                value={colorName}
                onChange={(event) => {
                  setColorName(event.target.value);
                  setColorNameEdited(true);
                }}
                maxLength={60}
                placeholder={extraction ? "" : "Terisi otomatis dari foto"}
              />
            </label>
            <label className="field">
              <span>Koreksi warna</span>
              <input
                className="color-input"
                type="color"
                value={appearance.primaryColor.slice(0, 7)}
                disabled={!extraction}
                onChange={(event) => {
                  setColorOverride(event.target.value);
                  if (!colorNameEdited) setColorName(describeColor(event.target.value));
                }}
                aria-label="Koreksi warna utama pakaian"
              />
            </label>
            <label className="upload-field field--full">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              <Upload aria-hidden="true" />
              <span>{file ? file.name : "Pilih foto pakaian"}</span>
              <small>JPEG, PNG, atau WebP · maksimum 10 MiB</small>
            </label>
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

          <div className="studio-preview-block">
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
  );
}
