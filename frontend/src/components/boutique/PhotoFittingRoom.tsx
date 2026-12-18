"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Check, Crop, ImageDown, ImagePlus, Loader2, RotateCcw, ShoppingBasket, X } from "lucide-react";
import { ImageCropper } from "@/components/ui/ImageCropper";
import { CATEGORY_BY_ID, finalPrice, formatRupiah, parseSizes, type BoutiqueProduct } from "@/store3d/catalog";
import { SLOT_LABEL, TRY_ON_SLOTS, slotForCategory, type TryOnSlot } from "@/fitting/TryOnEngine";
import { garmentReference } from "./tryon-utils";

type Outfit = Record<TryOnSlot, string | null>;
type Sizes = Record<string, string>;

export interface PhotoFittingRoomHandle {
  download: () => void;
  openPhotoPicker: () => void;
}

const EMPTY_OUTFIT: Outfit = { top: null, bottom: null, shoes: null };
const PHOTO_MAX_SIDE = 1280;
const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Perkecil foto badan agar unggahan ringan, lalu jadikan data URL JPEG. */
async function readPersonPhoto(file: File): Promise<string> {
  if (!PHOTO_TYPES.has(file.type)) throw new Error("Pilih foto JPG, PNG, atau WebP.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Browser tidak dapat memproses foto ini.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.9);
}

function outfitKey(photoId: number, outfit: Outfit): string {
  return `${photoId}|${outfit.top ?? ""}|${outfit.bottom ?? ""}|${outfit.shoes ?? ""}`;
}

function ProductThumb({ product }: { product: BoutiqueProduct }) {
  if (product.imageUrl?.startsWith("https://")) {
    // Foto produk dari storage penjual; ukurannya kecil, next/image tidak diperlukan.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={product.imageUrl} alt="" className="size-full object-cover" loading="lazy" />;
  }
  return (
    <span className="grid size-full place-items-center bg-canvas-soft">
      <span
        className="size-11 rounded-full border border-line shadow-sm"
        style={{
          background: `linear-gradient(135deg, ${product.appearance.primaryColor} 0 60%, ${product.appearance.secondaryColor} 60% 100%)`,
        }}
      />
    </span>
  );
}

/**
 * Ruang coba berbasis foto: pembeli memotong & mengunggah satu foto seluruh badan,
 * memadupadankan koleksi atasan, bawahan, serta sepatu, lalu memasukkannya ke keranjang.
 */
export const PhotoFittingRoom = forwardRef<
  PhotoFittingRoomHandle,
  {
    products: BoutiqueProduct[] | null;
    productError: string | null;
    configured: boolean | null;
    storeName: string;
    /** Mengembalikan pesan galat bila keranjang gagal disimpan. */
    onAddToCart: (items: BoutiqueProduct[]) => string | null;
  }
>(function PhotoFittingRoom({ products, productError, configured, storeName, onAddToCart }, ref) {
  const fileRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const consentRef = useRef(false);
  const [photo, setPhoto] = useState<{ id: number; url: string } | null>(null);
  const [sourcePhotoFile, setSourcePhotoFile] = useState<File | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [outfit, setOutfit] = useState<Outfit>(EMPTY_OUTFIT);
  const [results, setResults] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Sizes>({});

  useEffect(() => {
    return () => {
      requestRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const available = useMemo(() => (products ?? []).filter((product) => product.stock > 0), [products]);
  const worn = TRY_ON_SLOTS.flatMap((slot) => {
    const product = available.find((item) => item.id === outfit[slot]);
    return product ? [{ slot, product }] : [];
  });
  const currentKey = photo ? outfitKey(photo.id, outfit) : "";
  const shown = photo ? (worn.length > 0 ? results[currentKey] : photo.url) : null;

  const generate = useCallback(
    async (next: Outfit, previous: Outfit) => {
      if (!photo) return;
      const key = outfitKey(photo.id, next);
      const items = TRY_ON_SLOTS.flatMap((slot) => {
        const product = available.find((item) => item.id === next[slot]);
        return product ? [product] : [];
      });
      if (items.length === 0 || results[key]) return;
      const requestId = ++requestRef.current;
      setBusy(true);
      setError(null);
      try {
        const res = await fetch("/api/tryon-photo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            personImage: photo.url,
            orientation: "portrait",
            garments: items.map((product) => ({
              name: product.name,
              description:
                `${SLOT_LABEL[slotForCategory(product.category)]}, ${CATEGORY_BY_ID[product.category].label}, ` +
                `warna ${product.colorName || product.appearance.primaryColor}`,
              image: garmentReference(product),
            })),
          }),
        });
        const body = (await res.json().catch(() => null)) as { image?: string; message?: string } | null;
        if (!res.ok || !body?.image) throw new Error(body?.message ?? "Pakaian belum bisa dipasang. Coba lagi.");
        const image = body.image;
        setResults((current) => ({ ...current, [key]: image }));
      } catch (reason: unknown) {
        if (requestId === requestRef.current) {
          setOutfit(previous);
          setError(reason instanceof Error ? reason.message : "Pakaian belum bisa dipasang. Coba lagi.");
        }
      } finally {
        if (requestId === requestRef.current) setBusy(false);
      }
    },
    [photo, available, results],
  );

  const applyOutfit = (next: Outfit) => {
    const needsAi = photo && TRY_ON_SLOTS.some((key) => next[key]) && !results[outfitKey(photo.id, next)];
    if (needsAi && !consentRef.current) {
      const ok = window.confirm(
        "Untuk mengganti pakaian, foto Anda dan foto produk dikirim ke OpenAI lalu diproses AI.\n" +
          "Foto tidak disimpan di server Virtualy.\n\nLanjutkan?",
      );
      if (!ok) return;
      consentRef.current = true;
    }
    const previous = outfit;
    setOutfit(next);
    void generate(next, previous);
  };

  const choose = (product: BoutiqueProduct) => {
    if (busy) return;
    const slot = slotForCategory(product.category);
    applyOutfit({ ...outfit, [slot]: outfit[slot] === product.id ? null : product.id });
  };

  const clearSlot = (slot: TryOnSlot) => {
    if (busy || !outfit[slot]) return;
    applyOutfit({ ...outfit, [slot]: null });
  };

  const pickPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!PHOTO_TYPES.has(file.type)) {
      setError("Pilih foto JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      setError("Ukuran foto maksimal 10 MB.");
      return;
    }
    setError(null);
    setSourcePhotoFile(file);
    setCropFile(file);
  };

  const applyCroppedPhoto = async (cropped: File) => {
    try {
      const url = await readPersonPhoto(cropped);
      requestRef.current += 1;
      setBusy(false);
      setError(null);
      setPhoto({ id: Date.now(), url });
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Foto tidak dapat dibaca.");
    }
  };

  // Ganti foto: pakaian yang sudah dipilih langsung dipasang ke foto baru.
  useEffect(() => {
    if (photo && TRY_ON_SLOTS.some((slot) => outfit[slot])) void generate(outfit, EMPTY_OUTFIT);
    // Hanya saat foto berganti.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo?.id]);

  const needsSize = worn.filter(({ product }) => parseSizes(product.sizes).length > 1 && !sizes[product.id]);

  const addToCart = () => {
    if (worn.length === 0 || needsSize.length > 0) return;
    const items = worn.map(({ product }) => {
      const options = parseSizes(product.sizes);
      return { ...product, selectedSize: sizes[product.id] ?? (options.length === 1 ? options[0] : undefined) };
    });
    const failure = onAddToCart(items);
    if (failure) setError(failure);
    else setNotice(`${items.length} pakaian masuk keranjang`);
  };

  const download = useCallback(() => {
    if (!shown) return;
    const link = document.createElement("a");
    link.href = shown;
    link.download = `ruang-coba-${storeName}-${Date.now()}.${shown.startsWith("data:image/png") ? "png" : "jpg"}`;
    link.click();
  }, [shown, storeName]);

  const openPhotoPicker = useCallback(() => {
    if (busy) return;
    fileRef.current?.click();
    setNotice("Pilih foto seluruh badan untuk dicoba. Jika jendela file tidak terbuka otomatis, tekan tombol Pilih/Ganti foto.");
  }, [busy]);

  useImperativeHandle(ref, () => ({ download, openPhotoPicker }), [download, openPhotoPicker]);

  const stageEmpty = !photo;

  return (
    <>
      <div className="mx-auto grid w-full max-w-[1360px] gap-6 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] lg:items-start xl:gap-8">
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={pickPhoto}
          tabIndex={-1}
          aria-hidden="true"
        />

        {/* Panggung potret 3:4 */}
        <section
          data-tour="tryon-stage"
          aria-label="Foto ruang coba"
          className="mx-auto w-full max-w-[430px] rounded-2xl border border-line bg-surface p-3 shadow-[0_14px_38px_rgba(29,53,87,0.06)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.28)] sm:p-4"
        >
          <div className="relative aspect-[3/4] overflow-hidden rounded-xl border border-line bg-[radial-gradient(circle_at_50%_18%,rgba(207,239,242,0.58),#f8fcfd_72%)] dark:bg-[radial-gradient(circle_at_50%_18%,rgba(65,105,225,0.2),#111f33_74%)]">
            {shown ? (
              // Foto badan pembeli atau hasil AI berupa data URL lokal.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={shown} alt={worn.length > 0 ? "Anda memakai pakaian pilihan" : "Foto Anda"} className="size-full object-cover" />
            ) : photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.url} alt="Foto Anda" className="size-full object-cover opacity-55" />
            ) : (
              <div className="relative flex size-full flex-col items-center justify-center gap-5 px-6 text-center">
                {/* Penanda sudut bingkai potret */}
                <span className="pointer-events-none absolute left-4 top-4 size-5 rounded-tl-md border-l-2 border-t-2 border-primary/40" aria-hidden="true" />
                <span className="pointer-events-none absolute right-4 top-4 size-5 rounded-tr-md border-r-2 border-t-2 border-primary/40" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-4 left-4 size-5 rounded-bl-md border-b-2 border-l-2 border-primary/40" aria-hidden="true" />
                <span className="pointer-events-none absolute bottom-4 right-4 size-5 rounded-br-md border-b-2 border-r-2 border-primary/40" aria-hidden="true" />

                <svg viewBox="0 0 80 160" className="h-36 text-primary/25 dark:text-sky/30 sm:h-40" aria-hidden="true">
                  <circle cx="40" cy="18" r="13" fill="currentColor" />
                  <path d="M22 40h36l10 52-8 2-8-38v100h-9V100h-6v56h-9V56l-8 38-8-2z" fill="currentColor" />
                </svg>
                <div className="max-w-xs space-y-1.5">
                  <h2 className="font-brand text-lg font-bold tracking-tight text-ink">Unggah foto seluruh badan</h2>
                  <p className="text-xs leading-relaxed text-muted sm:text-sm">
                    Berdiri tegak menghadap kamera dengan cahaya merata, lalu sesuaikan ke bingkai potret 3:4.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(65,105,225,0.3)] transition-colors hover:bg-primary-hover active:scale-[0.98]"
                >
                  <ImagePlus className="size-4" strokeWidth={1.8} aria-hidden="true" />
                  Pilih foto
                </button>
              </div>
            )}

            {busy ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-navy/45 px-4 text-center backdrop-blur-[3px]" role="status">
                <span className="grid size-12 place-items-center rounded-2xl border border-white/20 bg-navy/85 text-sky shadow-lg">
                  <Loader2 className="size-6 animate-spin" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <p className="rounded-full border border-white/15 bg-navy/85 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm">
                  Memasang pakaian ke foto…
                </p>
              </div>
            ) : null}
          </div>

          {/* Bilah aksi studio di bawah bingkai potret (rapi dan responsif) */}
          {!stageEmpty ? (
            <div className={`mt-3 grid gap-2 ${sourcePhotoFile ? "grid-cols-3" : "grid-cols-2"}`}>
              {sourcePhotoFile ? (
                <button
                  type="button"
                  onClick={() => setCropFile(sourcePhotoFile)}
                  disabled={busy}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas-soft px-2.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50 sm:text-sm"
                >
                  <Crop className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  <span>Potong</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas-soft px-2.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50 sm:text-sm"
              >
                <RotateCcw className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                <span>Ganti</span>
              </button>
              <button
                type="button"
                onClick={download}
                disabled={!shown}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas-soft px-2.5 text-xs font-semibold text-ink transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50 sm:text-sm"
              >
                <ImageDown className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                <span>Simpan</span>
              </button>
            </div>
          ) : null}

          {error ? (
            <p role="alert" className="mt-3 rounded-xl border border-danger/40 bg-canvas-soft px-3.5 py-2.5 text-xs leading-relaxed text-danger sm:text-sm">
              {error}
            </p>
          ) : null}
          {configured === false ? (
            <p className="mt-3 rounded-xl border border-line bg-canvas-soft px-3.5 py-2.5 text-xs leading-relaxed text-muted">
              Mode foto AI aktif setelah OPENAI_API_KEY dipasang di server. Anda tetap dapat memakai mode cermin kamera.
            </p>
          ) : null}
        </section>

        {/* Panel padu padan koleksi */}
        <section
          data-tour="tryon-picker"
          aria-label="Pilih pakaian"
          className="min-w-0 space-y-5 rounded-2xl border border-line bg-surface p-4 shadow-[0_14px_38px_rgba(29,53,87,0.05)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.24)] sm:p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-brand text-xl font-bold tracking-tight text-ink">Padu padan koleksi</h2>
              <p className="mt-1 text-xs text-muted sm:text-sm">Pasang 1 atasan, 1 bawahan, dan 1 sepatu bersamaan.</p>
            </div>
            {available.length > 0 ? (
              <span className="rounded-full bg-ice/70 px-3 py-1 text-xs font-semibold text-navy dark:bg-primary/20 dark:text-sky tabular-nums">
                {available.length} tersedia
              </span>
            ) : null}
          </div>

          {/* Ringkasan 3 slot aktif */}
          <div className="grid grid-cols-3 gap-2">
            {TRY_ON_SLOTS.map((slot) => {
              const active = available.find((item) => item.id === outfit[slot]);
              return (
                <div
                  key={slot}
                  className={`flex min-w-0 items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 transition-colors ${
                    active
                      ? "border-primary/60 bg-ice/40 dark:bg-primary/15"
                      : "border-dashed border-line bg-canvas-soft"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block text-[11px] font-medium text-muted">{SLOT_LABEL[slot]}</span>
                    <span className={`block truncate text-xs font-semibold ${active ? "text-ink" : "text-muted/70"}`}>
                      {active ? active.name : "Kosong"}
                    </span>
                  </div>
                  {active ? (
                    <button
                      type="button"
                      onClick={() => clearSlot(slot)}
                      disabled={busy}
                      className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40"
                      aria-label={`Lepas ${SLOT_LABEL[slot]} ${active.name}`}
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>

          {products === null ? (
            productError ? (
              <p className="rounded-xl border border-danger/40 bg-canvas-soft px-4 py-3 text-sm text-danger">{productError}</p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-busy="true">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="space-y-2 rounded-xl border border-line bg-canvas-soft p-2.5">
                    <div className="aspect-[4/3] animate-pulse rounded-lg bg-line/60" />
                    <div className="h-3.5 w-3/4 animate-pulse rounded bg-line/60" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-line/50" />
                  </div>
                ))}
              </div>
            )
          ) : available.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line bg-canvas-soft px-4 py-10 text-center">
              <p className="text-sm font-medium text-ink">Toko ini belum punya produk tersedia</p>
              <p className="mt-1 text-xs text-muted">Coba cek lagi setelah pemilik toko menambah stok pakaian.</p>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-h-[420px] lg:overflow-y-auto lg:pr-1">
              {available.map((product) => {
                const slot = slotForCategory(product.category);
                const selected = outfit[slot] === product.id;
                const priceAfter = finalPrice(product);
                return (
                  <li key={product.id}>
                    <button
                      type="button"
                      onClick={() => choose(product)}
                      disabled={busy}
                      aria-pressed={selected}
                      className={`group flex w-full flex-col rounded-xl border p-2 text-left transition-[border-color,background-color,box-shadow] focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait ${
                        selected
                          ? "border-primary bg-ice/35 shadow-[0_0_0_1px_var(--color-primary)] dark:bg-primary/15"
                          : "border-line bg-canvas hover:border-cornflower hover:bg-canvas-soft"
                      }`}
                    >
                      <span className="relative block aspect-[4/3] w-full overflow-hidden rounded-lg border border-line/70 bg-canvas-soft">
                        <ProductThumb product={product} />
                        {selected ? (
                          <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-primary text-white shadow-sm">
                            <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
                          </span>
                        ) : null}
                        <span className="absolute bottom-1.5 left-1.5 rounded-md border border-white/25 bg-navy/75 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                          {SLOT_LABEL[slot]}
                        </span>
                      </span>
                      <span className="mt-2 truncate text-xs font-semibold text-ink sm:text-sm">{product.name}</span>
                      <span className="mt-0.5 flex items-baseline gap-1.5 text-xs tabular-nums">
                        <span className="font-semibold text-primary">{formatRupiah(priceAfter)}</span>
                        {(product.discountPercent ?? 0) > 0 ? (
                          <s className="text-[11px] text-muted">{formatRupiah(product.price)}</s>
                        ) : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {worn.length > 0 ? (
            <div className="space-y-3 border-t border-line pt-4">
              {worn.map(({ slot, product }) => {
                const options = parseSizes(product.sizes);
                return (
                  <div key={slot} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="rounded-md bg-canvas-soft px-2 py-0.5 text-xs font-medium text-muted">
                        {SLOT_LABEL[slot]}
                      </span>
                      <span className="truncate font-medium text-ink">{product.name}</span>
                    </div>
                    {options.length > 1 ? (
                      <span className="flex flex-wrap gap-1.5" role="group" aria-label={`Ukuran ${product.name}`}>
                        {options.map((size) => {
                          const picked = sizes[product.id] === size;
                          return (
                            <button
                              key={size}
                              type="button"
                              onClick={() => setSizes((current) => ({ ...current, [product.id]: size }))}
                              aria-pressed={picked}
                              className={`min-h-8 min-w-9 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                                picked
                                  ? "border-primary bg-primary text-white"
                                  : "border-line bg-canvas text-ink hover:border-cornflower"
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </span>
                    ) : options.length === 1 ? (
                      <span className="text-xs font-medium text-muted">Ukuran {options[0]}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={addToCart}
              disabled={worn.length === 0 || needsSize.length > 0}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(65,105,225,0.28)] transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
            >
              <ShoppingBasket className="size-4" strokeWidth={1.8} aria-hidden="true" />
              {needsSize.length > 0 ? "Pilih ukuran dulu" : "Masukkan ke keranjang"}
            </button>
            {notice ? (
              <p role="status" className="text-center text-xs font-medium text-primary sm:text-sm">
                {notice}
              </p>
            ) : null}
          </div>
        </section>
      </div>

      {cropFile ? (
        <ImageCropper
          file={cropFile}
          aspect={3 / 4}
          outputMaxSide={PHOTO_MAX_SIDE}
          kicker="Potong foto ruang coba"
          title="Potong foto seluruh badan"
          hint="Posisikan tubuh tegak di dalam bingkai potret 3:4 agar pas dengan tampilan ruang coba."
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => {
            setCropFile(null);
            void applyCroppedPhoto(cropped);
          }}
        />
      ) : null}
    </>
  );
});
