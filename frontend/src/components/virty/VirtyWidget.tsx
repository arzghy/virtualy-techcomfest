"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, ImagePlus, Loader2, MapPin, Mic, Send, Square, Store, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isApiEnabled } from "@/lib/api-client";
import { uploadImage } from "@/lib/upload-image";
import { setPendingMapFocus, storeSlug } from "@/dashboard/stores";
import { CATEGORY_BY_ID, describeColor, formatRupiah } from "@/store3d/catalog";
import { extractGarmentImage } from "@/utils/imageColorPattern";
import {
  TOOL_LABELS,
  confirmVirtyDelete,
  getVirtyStatus,
  runVirtyAction,
  sendVirtyMessage,
  transcribe,
  type VirtyAttachment,
  type VirtyContext,
  type VirtyPendingDelete,
  type VirtyProductCard,
  type VirtyReply,
  type VirtyStatus,
  type VirtyStoreCard,
} from "@/virty/virty-api";
import { MAX_DURATION_MS, RecorderError, VoiceRecorder, isRecordingSupported } from "@/virty/VoiceRecorder";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools?: string[];
  products?: VirtyProductCard[];
  stores?: VirtyStoreCard[];
  confirm?: VirtyPendingDelete;
  photoColor?: string;
  failed?: boolean;
}

interface PendingPhoto {
  preview: string;
  attachment: VirtyAttachment;
}

type Mode = "idle" | "listening" | "transcribing" | "thinking";

const STORAGE_KEY = "virtualy.virty.chat";
const AUTO_SEND_KEY = "virtualy.virty.autosend";
const MAX_STORED = 40;

const COMMON_PROMPTS = ["Cari kemeja di bawah 150rb", "Toko rating tertinggi", "Toko terdekat dariku"];
const OWNER_PROMPTS = ["Tambah produk baru", "Cek produk stok menipis", "Beri diskon 10% semua kaos"];

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random());
}

function errorText(reason: unknown) {
  return reason instanceof Error ? reason.message : String(reason);
}

function loadEntries(): ChatEntry[] {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as ChatEntry[]).slice(-MAX_STORED) : [];
  } catch {
    return [];
  }
}

/** Maskot Virty: burung bulat putih dengan aksen royal blue dan sky blue. */
export function VirtyAvatar({ className, listening = false }: { className?: string; listening?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M27 9c2-5 8-6 10-2-3 0-5 2-6 4z" fill="#4169E1" />
      <ellipse cx="32" cy="36" rx="22" ry="21" fill="#FFFFFF" stroke="#D8E6F4" strokeWidth="1.5" />
      <path d="M12 38c-4 6-3 12 3 14 2-5 4-9 5-14z" fill="#8FCDF3" />
      <path d="M52 38c4 6 3 12-3 14-2-5-4-9-5-14z" fill="#4169E1" />
      <circle cx="24" cy="33" r="4.4" fill="#1D3557" />
      <circle cx="40" cy="33" r="4.4" fill="#1D3557" />
      <circle cx="25.4" cy="31.6" r="1.4" fill="#FFFFFF" />
      <circle cx="41.4" cy="31.6" r="1.4" fill="#FFFFFF" />
      <circle cx="19" cy="41" r="3" fill="#8FCDF3" opacity="0.7" />
      <circle cx="45" cy="41" r="3" fill="#8FCDF3" opacity="0.7" />
      <path d={listening ? "M29 39h6l-3 4z" : "M29 39h6l-3 3z"} fill="#F2A33A" />
      <path d="M22 53c6 3 14 3 20 0l-2 4c-5 2-11 2-16 0z" fill="#4169E1" />
    </svg>
  );
}

function ProductCard({ product }: { product: VirtyProductCard }) {
  const router = useRouter();
  const discounted = product.discount_percent > 0;
  const focus = () => {
    const handled = runVirtyAction({
      type: "FOCUS_PRODUCT",
      storeId: product.store_id,
      storeName: product.store_name,
      category: product.category,
    });
    if (!handled) router.push(`/simulation/${storeSlug(product.store_name)}`);
  };
  return (
    <li className="flex gap-3 rounded-lg border border-line bg-canvas p-2.5">
      <span
        className="mt-0.5 size-9 shrink-0 rounded-md border border-line"
        style={{ backgroundColor: product.primary_color }}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{product.name}</p>
        <p className="truncate text-xs text-muted">
          {CATEGORY_BY_ID[product.category]?.label ?? product.category} · {product.store_name}
        </p>
        <p className="mt-1 text-sm tabular-nums">
          <span className="font-semibold">{formatRupiah(product.final_price)}</span>
          {discounted ? (
            <span className="ml-1.5 text-xs text-muted">
              <s>{formatRupiah(product.price)}</s> −{product.discount_percent}%
            </span>
          ) : null}
        </p>
        <p className="text-xs text-muted">
          {product.stock > 0 ? `Stok ${product.stock}` : "Stok habis"}
          {product.sizes.length ? ` · ${product.sizes.join(", ")}` : ""}
        </p>
        <button type="button" onClick={focus} className="mt-1.5 text-xs font-semibold text-primary hover:underline">
          Lihat di rak 3D
        </button>
      </div>
    </li>
  );
}

function StoreCard({ store }: { store: VirtyStoreCard }) {
  const router = useRouter();
  const showOnMap = () => {
    const handled = runVirtyAction({
      type: "SHOW_STORE_ON_MAP",
      storeId: store.id,
      latitude: store.latitude,
      longitude: store.longitude,
    });
    if (!handled) {
      setPendingMapFocus(store.id);
      router.push("/dashboard");
    }
  };
  const visit = () => {
    const handled = runVirtyAction({ type: "VISIT_STORE", storeId: store.id, storeName: store.name });
    if (!handled) router.push(`/simulation/${storeSlug(store.name)}`);
  };
  return (
    <li className="overflow-hidden rounded-lg border border-line bg-canvas">
      <div className="flex gap-3 p-2.5">
        {store.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.image_url} alt="" className="size-11 shrink-0 rounded-md object-cover" />
        ) : (
          <span className="grid size-11 shrink-0 place-items-center rounded-md bg-canvas-soft text-muted">
            <Store className="size-5" strokeWidth={1.6} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{store.name}</p>
          <p className="truncate text-xs text-muted">{store.address}</p>
          <p className="text-xs text-muted tabular-nums">
            {store.rating_count > 0 ? `★ ${store.rating_avg.toFixed(1)} (${store.rating_count})` : "Belum ada ulasan"}
            {` · ${store.product_count} produk`}
            {store.distance_km !== undefined ? ` · ${store.distance_km.toLocaleString("id-ID")} km` : ""}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 border-t border-line text-xs font-semibold">
        <button type="button" onClick={showOnMap} className="inline-flex items-center justify-center gap-1.5 py-2 hover:bg-canvas-soft">
          <MapPin className="size-3.5" aria-hidden="true" /> Lihat di peta
        </button>
        <button
          type="button"
          onClick={visit}
          className="inline-flex items-center justify-center gap-1.5 border-l border-line py-2 text-primary hover:bg-canvas-soft"
        >
          Kunjungi toko 3D
        </button>
      </div>
    </li>
  );
}

function Waveform({ recorder }: { recorder: VoiceRecorder }) {
  const [levels, setLevels] = useState([0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1]);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    let frame = 0;
    let last = 0;
    const loop = (time: number) => {
      if (time - last > 80) {
        last = time;
        const level = recorder.level();
        setLevels((current) => [...current.slice(1), Math.max(0.08, level)]);
        setElapsed(recorder.elapsedMs());
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [recorder]);
  const seconds = Math.floor(elapsed / 1000);
  return (
    <div className="flex flex-1 items-center gap-3 px-2" aria-live="polite">
      <span className="flex h-6 items-center gap-[3px]" aria-hidden="true">
        {levels.map((level, index) => (
          <span key={index} className="w-[3px] rounded-full bg-primary" style={{ height: `${Math.round(4 + level * 20)}px` }} />
        ))}
      </span>
      <span className="text-sm tabular-nums text-muted">
        0:{String(seconds).padStart(2, "0")} / 1:00
      </span>
      <span className="sr-only">Virty sedang mendengarkan, maksimal {MAX_DURATION_MS / 1000} detik</span>
    </div>
  );
}

export interface VirtyWidgetProps {
  /** Dibaca setiap kali pesan dikirim agar lokasi dan toko aktif selalu terbaru. */
  getContext: () => VirtyContext;
  /** Pemilik toko boleh melampirkan foto pakaian untuk produk baru. */
  canManageProducts?: boolean;
  /** Posisi tombol melayang, misalnya agar tidak menutupi kontrol peta. */
  anchorClassName?: string;
}

/** Tombol melayang Virty beserta panel chat, mikrofon, dan lampiran foto. */
export function VirtyWidget({ getContext, canManageProducts = false, anchorClassName = "bottom-5 right-5" }: VirtyWidgetProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<VirtyStatus | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>("idle");
  const [photo, setPhoto] = useState<PendingPhoto | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoSend, setAutoSend] = useState(true);
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    setEntries(loadEntries());
    setAutoSend(window.localStorage.getItem(AUTO_SEND_KEY) !== "0");
  }, []);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-MAX_STORED)));
    } catch {
      // Penyimpanan penuh atau diblokir: riwayat hanya hilang saat pindah halaman.
    }
  }, [entries]);

  useEffect(() => {
    if (!open || status) return;
    void getVirtyStatus().then(setStatus);
  }, [open, status]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [entries, mode]);

  // Mikrofon wajib mati bila panel ditutup atau komponen dilepas.
  useEffect(() => {
    if (!open && recorderRef.current?.recording) {
      recorderRef.current.cancel();
      setMode("idle");
    }
  }, [open]);
  useEffect(() => () => recorderRef.current?.cancel(), []);

  const applyReply = useCallback((reply: VirtyReply) => {
    setEntries((current) => [
      ...current,
      {
        id: newId(),
        role: "assistant",
        text: reply.reply,
        tools: reply.executed_tools,
        products: reply.cards.products,
        stores: reply.cards.stores,
        confirm: reply.confirm_delete,
      },
    ]);
    for (const action of reply.ui_actions) runVirtyAction(action);
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (!message) return;
      const attached = photo;
      const history = entries
        .filter((entry) => !entry.failed && entry.text)
        .slice(-12)
        .map((entry) => ({ role: entry.role, text: entry.text }));
      setEntries((current) => [
        ...current,
        { id: newId(), role: "user", text: message, photoColor: attached?.attachment.primary_color },
      ]);
      setDraft("");
      setPhoto(null);
      setNotice(null);
      setMode("thinking");
      try {
        applyReply(await sendVirtyMessage({ message, history, context: getContext(), attachment: attached?.attachment }));
      } catch (reason: unknown) {
        setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(reason), failed: true }]);
      } finally {
        setMode("idle");
      }
    },
    [applyReply, entries, getContext, photo],
  );

  const confirmDelete = async (entryId: string, pending: VirtyPendingDelete) => {
    setEntries((current) => current.map((entry) => (entry.id === entryId ? { ...entry, confirm: undefined } : entry)));
    setMode("thinking");
    try {
      applyReply(await confirmVirtyDelete(pending.product_id, getContext()));
    } catch (reason: unknown) {
      setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(reason), failed: true }]);
    } finally {
      setMode("idle");
    }
  };

  const cancelDelete = (entryId: string, pending: VirtyPendingDelete) => {
    setEntries((current) => [
      ...current.map((entry) => (entry.id === entryId ? { ...entry, confirm: undefined } : entry)),
      { id: newId(), role: "assistant", text: `Oke, ${pending.product_name} tetap di rak.` },
    ]);
  };

  const stopRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder?.recording) return;
    setMode("transcribing");
    try {
      const audio = await recorder.stop();
      const text = await transcribe(audio);
      if (!text) throw new RecorderError("Virty tidak mendengar kata apa pun. Coba lagi lebih dekat ke mikrofon.");
      if (autoSend) {
        await send(text);
      } else {
        setDraft(text);
        setMode("idle");
        inputRef.current?.focus();
      }
    } catch (reason: unknown) {
      setNotice(errorText(reason));
      setMode("idle");
    }
  }, [autoSend, send]);
  stopRef.current = () => void stopRecording();

  const startRecording = async () => {
    setNotice(null);
    const recorder = new VoiceRecorder(() => stopRef.current());
    recorderRef.current = recorder;
    try {
      await recorder.start();
      setMode("listening");
    } catch (reason: unknown) {
      recorderRef.current = null;
      setNotice(errorText(reason));
    }
  };

  const attachPhoto = async (file: File) => {
    setNotice(null);
    setPreparingPhoto(true);
    try {
      const extraction = await extractGarmentImage(file, "auto");
      const texture =
        extraction.patternTexture && isApiEnabled() ? await uploadImage("fabric-textures", extraction.patternTexture) : null;
      setPhoto({
        preview: URL.createObjectURL(file),
        attachment: {
          primary_color: extraction.primaryColor,
          secondary_color: extraction.secondaryColor,
          texture_mode: texture ? extraction.textureMode : "plain",
          pattern_texture_url: texture,
          color_name: describeColor(extraction.primaryColor),
        },
      });
      inputRef.current?.focus();
    } catch (reason: unknown) {
      setNotice(`Foto belum bisa dipakai. ${errorText(reason)}`);
    } finally {
      setPreparingPhoto(false);
    }
  };

  useEffect(() => {
    const preview = photo?.preview;
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [photo?.preview]);

  const busy = mode !== "idle";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) void send(draft);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (!busy) void send(draft);
    }
  };

  const chatReady = status?.chat === true;
  const micReady = status?.stt === true && isRecordingSupported();
  const statusLine =
    mode === "listening"
      ? "Mendengarkan…"
      : mode === "transcribing"
        ? "Menyalin suaramu…"
        : mode === "thinking"
          ? "Memeriksa database…"
          : "Siap membantu";
  const prompts = canManageProducts ? [...COMMON_PROMPTS, ...OWNER_PROMPTS] : COMMON_PROMPTS;
  const recorder = recorderRef.current;

  return (
    <div className={cn("pointer-events-none fixed z-40 flex flex-col items-end gap-3", anchorClassName)}>
      {open ? (
        <section
          role="dialog"
          aria-label="Obrolan dengan Virty"
          className="pointer-events-auto flex h-[min(620px,calc(100dvh-7rem))] w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <VirtyAvatar className="size-9" listening={mode === "listening"} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-tight">Virty</p>
              <p className="text-xs text-muted" aria-live="polite">
                {statusLine}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-canvas-soft hover:text-ink"
              aria-label="Tutup obrolan Virty"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
            {status && !chatReady ? (
              <p className="rounded-lg bg-canvas-soft px-3 py-2.5 text-sm text-muted">
                {isApiEnabled()
                  ? "Virty belum diaktifkan di server. Isi AI_API_KEY di backend lalu jalankan ulang server."
                  : "Virty butuh server Virtualy. Isi NEXT_PUBLIC_API_URL agar bisa mencari ke database."}
              </p>
            ) : null}
            {entries.length === 0 ? (
              <div className="space-y-1 text-sm">
                <p className="font-medium">Halo, aku Virty!</p>
                <p className="text-muted">
                  Aku bisa mencari produk, toko terdekat, dan ulasan.
                  {canManageProducts ? " Aku juga bisa menambah, mengubah, atau menghapus produk di tokomu." : ""}
                </p>
              </div>
            ) : null}
            {entries.map((entry) =>
              entry.role === "user" ? (
                <div key={entry.id} className="flex justify-end">
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-white">
                    {entry.photoColor ? (
                      <span className="mb-1 flex items-center gap-1.5 text-xs text-white/80">
                        <span className="size-3 rounded-full border border-white/60" style={{ backgroundColor: entry.photoColor }} />
                        Foto terlampir
                      </span>
                    ) : null}
                    {entry.text}
                  </p>
                </div>
              ) : (
                <div key={entry.id} className="space-y-2">
                  {entry.tools?.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {entry.tools.map((tool) => (
                        <li key={tool} className="inline-flex items-center gap-1 rounded-md bg-ice px-2 py-0.5 text-[11px] font-medium text-navy">
                          <Check className="size-3" aria-hidden="true" />
                          {TOOL_LABELS[tool] ?? tool}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <p
                    className={cn(
                      "max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md px-3.5 py-2 text-sm",
                      entry.failed ? "border border-danger text-danger" : "bg-canvas-soft",
                    )}
                  >
                    {entry.text}
                  </p>
                  {entry.stores?.length ? (
                    <ul className="space-y-2">
                      {entry.stores.map((store) => (
                        <StoreCard key={store.id} store={store} />
                      ))}
                    </ul>
                  ) : null}
                  {entry.products?.length ? (
                    <ul className="space-y-2">
                      {entry.products.map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </ul>
                  ) : null}
                  {entry.confirm ? (
                    <ConfirmDelete
                      pending={entry.confirm}
                      disabled={busy}
                      onConfirm={(pending) => void confirmDelete(entry.id, pending)}
                      onCancel={(pending) => cancelDelete(entry.id, pending)}
                    />
                  ) : null}
                </div>
              ),
            )}
            {mode === "thinking" ? (
              <p className="inline-flex items-center gap-2 text-sm text-muted">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Virty sedang mencari…
              </p>
            ) : null}
          </div>

          {chatReady && !busy && entries.length < 2 ? (
            <div className="flex gap-1.5 overflow-x-auto px-4 pb-2">
              {prompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void send(prompt)}
                  className="shrink-0 rounded-full border border-line px-3 py-1 text-xs transition-colors hover:border-primary hover:text-primary"
                >
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          {notice ? <p className="mx-4 mb-2 rounded-lg bg-canvas-soft px-3 py-2 text-xs text-danger">{notice}</p> : null}

          {photo ? (
            <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg border border-line p-1.5 text-xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.preview} alt="" className="size-9 rounded object-cover" />
              <span className="size-4 rounded-full border border-line" style={{ backgroundColor: photo.attachment.primary_color }} />
              <span className="flex-1 truncate text-muted">
                {photo.attachment.color_name} · {photo.attachment.texture_mode === "plain" ? "polos" : "motif"}
              </span>
              <button type="button" onClick={() => setPhoto(null)} className="rounded p-1 text-muted hover:text-ink" aria-label="Hapus foto">
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <form onSubmit={submit} className="flex items-end gap-1.5 border-t border-line p-2.5">
            {mode === "listening" && recorder ? (
              <>
                <Waveform recorder={recorder} />
                <button
                  type="button"
                  onClick={() => {
                    recorder.cancel();
                    setMode("idle");
                  }}
                  className="rounded-lg p-2 text-muted hover:text-ink"
                  aria-label="Batalkan rekaman"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => void stopRecording()} className="rounded-lg bg-primary p-2 text-white" aria-label="Selesai bicara">
                  <Square className="size-4" fill="currentColor" aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                {canManageProducts ? (
                  <>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = "";
                        if (file) void attachPhoto(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={!chatReady || busy || preparingPhoto}
                      className="rounded-lg p-2 text-muted transition-colors hover:text-primary disabled:opacity-40"
                      aria-label="Lampirkan foto pakaian"
                      title="Lampirkan foto pakaian"
                    >
                      {preparingPhoto ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-4" aria-hidden="true" />}
                    </button>
                  </>
                ) : null}
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onKeyDown}
                  rows={1}
                  maxLength={2000}
                  disabled={!chatReady}
                  placeholder={mode === "transcribing" ? "Menyalin suara…" : "Tanya Virty…"}
                  className="max-h-28 min-h-[38px] flex-1 resize-none rounded-lg border border-line bg-canvas px-3 py-2 text-sm outline-none focus:border-primary disabled:opacity-50"
                  aria-label="Pesan untuk Virty"
                />
                {micReady ? (
                  <button
                    type="button"
                    onClick={() => void startRecording()}
                    disabled={busy}
                    className="rounded-lg p-2 text-muted transition-colors hover:text-primary disabled:opacity-40"
                    aria-label="Bicara dengan Virty"
                    title="Bicara dengan Virty"
                  >
                    {mode === "transcribing" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Mic className="size-4" aria-hidden="true" />}
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={!chatReady || busy || !draft.trim()}
                  className="rounded-lg bg-primary p-2 text-white disabled:opacity-40"
                  aria-label="Kirim pesan"
                >
                  <Send className="size-4" aria-hidden="true" />
                </button>
              </>
            )}
          </form>
          {micReady ? (
            <label className="flex items-center gap-2 px-4 pb-2.5 text-[11px] text-muted">
              <input
                type="checkbox"
                checked={autoSend}
                onChange={(event) => {
                  setAutoSend(event.target.checked);
                  window.localStorage.setItem(AUTO_SEND_KEY, event.target.checked ? "1" : "0");
                }}
                className="accent-[#4169E1]"
              />
              Kirim otomatis setelah selesai bicara
            </label>
          ) : null}
        </section>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="pointer-events-auto relative grid size-14 place-items-center rounded-full border border-line bg-surface shadow-lg transition-transform hover:-translate-y-0.5"
        aria-label={open ? "Tutup Virty" : "Buka Virty"}
        aria-expanded={open}
      >
        <VirtyAvatar className="size-10" listening={mode === "listening"} />
        <span
          className={cn(
            "absolute right-1 top-1 size-3 rounded-full border-2 border-surface",
            mode === "listening" ? "bg-danger" : mode === "idle" ? "bg-emerald-500" : "bg-primary",
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

function ConfirmDelete({
  pending,
  disabled,
  onConfirm,
  onCancel,
}: {
  pending: VirtyPendingDelete;
  disabled: boolean;
  onConfirm: (pending: VirtyPendingDelete) => void;
  onCancel: (pending: VirtyPendingDelete) => void;
}) {
  return (
    <div className="rounded-lg border border-danger p-3 text-sm">
      <p>
        Hapus <span className="font-semibold">{pending.product_name}</span> dari rak tokomu?
      </p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onConfirm(pending)}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Trash2 className="size-3.5" aria-hidden="true" /> Ya, hapus
        </button>
        <button type="button" onClick={() => onCancel(pending)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold">
          Batal
        </button>
      </div>
    </div>
  );
}
