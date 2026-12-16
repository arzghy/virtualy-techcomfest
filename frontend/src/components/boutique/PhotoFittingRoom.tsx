"use client";

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Check, ImageDown, ImagePlus, Loader2, RotateCcw } from "lucide-react";
import { CATEGORY_BY_ID, finalPrice, formatRupiah, parseSizes, type BoutiqueProduct } from "@/store3d/catalog";
import { SLOT_LABEL, TRY_ON_SLOTS, slotForCategory, type TryOnSlot } from "@/fitting/TryOnEngine";

type Outfit = Record<TryOnSlot, string | null>;
type Sizes = Record<string, string>;

const EMPTY_OUTFIT: Outfit = { top: null, bottom: null, shoes: null };
const PHOTO_MAX_SIDE = 1280;

/** Foto produk asli bila ada; selain itu kotak warna utama produk. */
function referenceImage(product: BoutiqueProduct): string | null {
  if (product.imageUrl?.startsWith("https://")) return product.imageUrl;
  if (product.appearance.patternTexture?.startsWith("data:image/")) return product.appearance.patternTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = product.appearance.primaryColor;
  context.fillRect(0, 0, 256, 256);
  return canvas.toDataURL("image/png");
}

/** Perkecil foto badan agar unggahan ringan, lalu jadikan data URL JPEG. */
async function readPersonPhoto(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Pilih foto JPG, PNG, atau WebP.");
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
    return <img src={product.imageUrl} alt="" className="size-full object-contain" loading="lazy" />;
  }
  return (
    <span className="grid size-full place-items-center">
      <span className="size-14 rounded-full border border-line" style={{ backgroundColor: product.appearance.primaryColor }} />
    </span>
  );
}

/**
 * Ruang coba berbasis foto: pembeli mengunggah satu foto seluruh badan,
 * memilih pakaian dari karusel, lalu AI mengganti pakaian di foto tersebut.
 */
export function PhotoFittingRoom({
  products,
  productError,
  configured,
  storeName,
  onAddToCart,
}: {
  products: BoutiqueProduct[] | null;
  productError: string | null;
  configured: boolean | null;
  storeName: string;
  /** Mengembalikan pesan galat bila keranjang gagal disimpan. */
  onAddToCart: (items: BoutiqueProduct[]) => string | null;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const consentRef = useRef(false);
  const [photo, setPhoto] = useState<{ id: number; url: string } | null>(null);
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

  const available = (products ?? []).filter((product) => product.stock > 0);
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
              image: referenceImage(product),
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

  const choose = (product: BoutiqueProduct) => {
    if (busy) return;
    const slot = slotForCategory(product.category);
    const next = { ...outfit, [slot]: outfit[slot] === product.id ? null : product.id };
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

  const pickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const url = await readPersonPhoto(file);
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

  const download = () => {
    if (!shown) return;
    const link = document.createElement("a");
    link.href = shown;
    link.download = `ruang-coba-${storeName}-${Date.now()}.${shown.startsWith("data:image/png") ? "png" : "jpg"}`;
    link.click();
  };

  const stageEmpty = !photo;

  return (
    <div className="mx-auto grid w-full max-w-[1080px] gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] lg:items-start">
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => void pickPhoto(event)} tabIndex={-1} aria-hidden="true" />

      <section data-tour="tryon-stage" aria-label="Foto ruang coba" className="mx-auto w-full max-w-[min(440px,calc(56dvh*0.75))] lg:max-w-[440px]">
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-[#eeece8] dark:bg-[#1a2433]">
          {shown ? (
            // Foto badan pembeli atau hasil AI berupa data URL lokal.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown} alt={worn.length > 0 ? "Anda memakai pakaian pilihan" : "Foto Anda"} className="size-full object-cover" />
          ) : photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.url} alt="Foto Anda" className="size-full object-cover opacity-60" />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-4 px-8 text-center">
              <svg viewBox="0 0 80 160" className="h-40 text-ink" fillOpacity={0.12} aria-hidden="true">
                <circle cx="40" cy="18" r="13" fill="currentColor" />
                <path d="M22 40h36l10 52-8 2-8-38v100h-9V100h-6v56h-9V56l-8 38-8-2z" fill="currentColor" />
              </svg>
              <div>
                <p className="font-medium">Unggah foto seluruh badan</p>
                <p className="mt-1 text-sm text-muted">Berdiri tegak menghadap kamera, latar polos, cahaya terang</p>
              </div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={configured === false}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-canvas transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
              >
                <ImagePlus className="size-4" strokeWidth={1.6} aria-hidden="true" /> Pilih foto
              </button>
            </div>
          )}

          {busy ? (
            <div className="absolute inset-0 grid place-items-center bg-black/25 backdrop-blur-[2px]" role="status">
              <span className="inline-flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm shadow-sm">
                <Loader2 className="size-4 animate-spin" strokeWidth={1.6} aria-hidden="true" /> Memasang pakaian, 10 sampai 30 detik
              </span>
            </div>
          ) : null}

          {!stageEmpty ? (
            <div className="absolute right-3 top-3 flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
                className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-surface text-ink shadow-sm transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                aria-label="Ganti foto"
                title="Ganti foto"
              >
                <RotateCcw className="size-4" strokeWidth={1.6} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={download}
                disabled={!shown}
                className="inline-flex size-10 items-center justify-center rounded-lg border border-line bg-surface text-ink shadow-sm transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                aria-label="Simpan foto"
                title="Simpan foto"
              >
                <ImageDown className="size-4" strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        ) : null}
        {configured === false ? (
          <p className="mt-3 text-sm text-muted">Mode foto aktif setelah OPENAI_API_KEY dipasang di server. Mode kamera tetap bisa dipakai.</p>
        ) : null}
      </section>

      <section data-tour="tryon-picker" aria-label="Pilih pakaian" className="min-w-0 space-y-5">
        <div>
          <h2 className="font-medium">Pilih pakaian</h2>
          <p className="mt-1 text-sm text-muted">1 atasan, 1 bawahan, dan 1 sepatu bisa dipakai bersamaan</p>
        </div>

        {products === null ? (
          productError ? (
            <p className="text-sm text-danger">{productError}</p>
          ) : (
            <p className="text-sm text-muted">Memuat produk toko</p>
          )
        ) : available.length === 0 ? (
          <p className="text-sm text-muted">Toko ini belum punya produk yang tersedia</p>
        ) : (
          <ul className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 lg:mx-0 lg:grid lg:grid-cols-3 lg:overflow-visible lg:px-0">
            {available.map((product) => {
              const slot = slotForCategory(product.category);
              const selected = outfit[slot] === product.id;
              return (
                <li key={product.id} className="w-32 shrink-0 snap-start lg:w-auto">
                  <button
                    type="button"
                    onClick={() => choose(product)}
                    disabled={busy || !photo}
                    aria-pressed={selected}
                    className={`group block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed ${
                      !photo ? "opacity-60" : ""
                    }`}
                  >
                    <span
                      className={`relative block aspect-square overflow-hidden rounded-xl border bg-white p-2 transition-colors ${
                        selected ? "border-ink ring-1 ring-ink" : "border-line group-hover:border-muted"
                      }`}
                    >
                      <ProductThumb product={product} />
                      {selected ? (
                        <span className="absolute right-2 top-2 grid size-5 place-items-center rounded-full bg-ink text-canvas">
                          <Check className="size-3" strokeWidth={2} aria-hidden="true" />
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-2 block truncate text-sm">{product.name}</span>
                    <span className="block text-xs text-muted tabular-nums">
                      {SLOT_LABEL[slot]} · {formatRupiah(finalPrice(product))}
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
                <div key={slot} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                  <span className="w-20 shrink-0 text-muted">{SLOT_LABEL[slot]}</span>
                  <span className="min-w-0 flex-1 truncate">{product.name}</span>
                  {options.length > 1 ? (
                    <span className="flex flex-wrap gap-1" role="group" aria-label={`Ukuran ${product.name}`}>
                      {options.map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSizes((current) => ({ ...current, [product.id]: size }))}
                          aria-pressed={sizes[product.id] === size}
                          className={`min-h-8 min-w-8 rounded-md border px-2 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                            sizes[product.id] === size ? "border-ink bg-ink text-canvas" : "border-line hover:border-muted"
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        <button
          type="button"
          onClick={addToCart}
          disabled={worn.length === 0 || needsSize.length > 0}
          className="flex min-h-12 w-full items-center justify-center rounded-xl bg-ink px-4 text-sm font-medium text-canvas transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-40"
        >
          {needsSize.length > 0 ? "Pilih ukuran dulu" : "Masukkan ke keranjang"}
        </button>
        {notice ? (
          <p role="status" className="text-sm text-muted">
            {notice}
          </p>
        ) : null}
      </section>
    </div>
  );
}
