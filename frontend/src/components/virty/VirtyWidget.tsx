"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, HelpCircle, ImagePlus, Loader2, MapPin, Mic, Send, Square, Store, Trash2, X } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { useBoutiqueAudioContext } from "@/components/audio-provider";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { VIRTY_TOUR_KEY, buildVirtyTourSteps } from "@/components/tour/panel-tour-steps";
import { controlSpotlightTour, useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { cn } from "@/lib/utils";
import { ApiError, isApiEnabled } from "@/lib/api-client";
import { createClient } from "@/lib/supabase/client";
import { ImageCropper } from "@/components/ui/ImageCropper";
import { VirtyAvatar as VirtyHeadImage } from "./VirtyAvatar";
import { VirtyGaze } from "./VirtyGaze";
import "./virty-launcher.css";
import { prepareImageFile, uploadImage } from "@/lib/upload-image";
import { setPendingMapFocus, storeSlug } from "@/dashboard/stores";
import { CATEGORY_BY_ID, describeColor, formatRupiah } from "@/store3d/catalog";
import { extractGarmentImage } from "@/utils/imageColorPattern";
import {
  TOOL_LABELS,
  VIRTY_PAGE_PATHS,
  confirmVirtyDelete,
  confirmVirtyDeletes,
  confirmVirtyPurgeStore,
  confirmVirtyRedeem,
  confirmVirtyStoreDelete,
  clearVirtyHistory,
  fetchVirtyHistory,
  getVirtyStatus,
  queueVirtyAction,
  runVirtyAction,
  sendVirtyMessage,
  streamVirtyMessage,
  transcribe,
  type VirtyAttachment,
  type VirtyContext,
  type VirtyPendingDelete,
  type VirtyPendingRedeem,
  type VirtyProductCard,
  type VirtyReply,
  type VirtyStatus,
  type VirtyStoreCard,
} from "@/virty/virty-api";
import { MAX_DURATION_MS, RecorderError, VoiceRecorder, isRecordingSupported } from "@/virty/VoiceRecorder";
import { WebSpeechRecorder, isWebSpeechSupported } from "@/virty/WebSpeech";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools?: string[];
  products?: VirtyProductCard[];
  stores?: VirtyStoreCard[];
  confirm?: VirtyPendingDelete;
  redeem?: VirtyPendingRedeem;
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
const SPEAK_KEY = "virtualy.virty.speak";
const MAX_STORED = 40;
const HISTORY_MESSAGES = 20;

/** Membacakan jawaban Virty lewat Web Speech API (gratis, tanpa server). */
function speakReply(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "id-ID";
    utterance.rate = 1.02;
    const voice = window.speechSynthesis.getVoices().find((item) => item.lang?.toLowerCase().startsWith("id"));
    if (voice) utterance.voice = voice;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Beberapa peramban memblokir sintesis suara; abaikan saja.
  }
}

const COMMON_PROMPTS = ["Cari kemeja di bawah 150rb", "Toko rating tertinggi", "Toko terdekat dariku", "Buatkan toko baru"];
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

function ProductCard({ product, disabled = false }: { product: VirtyProductCard; disabled?: boolean }) {
  const router = useRouter();
  const discounted = product.discount_percent > 0;
  const focus = () => {
    if (disabled) return;
    const action = {
      type: "FOCUS_PRODUCT" as const,
      storeId: product.store_id,
      storeName: product.store_name,
      focusCategory: product.category,
      productId: product.id,
      productName: product.name,
    };
    const handled = runVirtyAction(action);
    if (!handled) {
      queueVirtyAction(action);
      if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock?.();
      router.push(`/simulation/${storeSlug(product.store_name)}`);
    }
  };
  return (
    <li className="flex gap-3 rounded-lg border border-line bg-canvas p-2.5">
      {product.image_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.image_url} alt="" className="mt-0.5 size-9 shrink-0 rounded-md border border-line object-cover" />
      ) : (
        <span
          className="mt-0.5 size-9 shrink-0 rounded-md border border-line"
          style={{ backgroundColor: product.primary_color }}
          aria-hidden="true"
        />
      )}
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
        <button
          type="button"
          onClick={focus}
          disabled={disabled}
          className="mt-1.5 text-xs font-semibold text-primary hover:underline disabled:pointer-events-none disabled:opacity-45"
        >
          Lihat di rak 3D
        </button>
      </div>
    </li>
  );
}

function StoreCard({ store, disabled = false }: { store: VirtyStoreCard; disabled?: boolean }) {
  const router = useRouter();
  const showOnMap = () => {
    if (disabled) return;
    const handled = runVirtyAction({
      type: "SHOW_STORE_ON_MAP",
      storeId: store.id,
      storeName: store.name,
      latitude: store.latitude,
      longitude: store.longitude,
    });
    if (!handled) {
      setPendingMapFocus(store.id);
      router.push("/dashboard");
    }
  };
  const visit = () => {
    if (disabled) return;
    const handled = runVirtyAction({ type: "VISIT_STORE", storeId: store.id, storeName: store.name });
    if (!handled) {
      if (typeof document !== "undefined" && document.pointerLockElement) document.exitPointerLock?.();
      router.push(`/simulation/${storeSlug(store.name)}`);
    }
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
        <button
          type="button"
          onClick={showOnMap}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-1.5 py-2 hover:bg-canvas-soft disabled:pointer-events-none disabled:opacity-45"
        >
          <MapPin className="size-3.5" aria-hidden="true" /> Lihat di peta
        </button>
        <button
          type="button"
          onClick={visit}
          disabled={disabled}
          className="inline-flex items-center justify-center gap-1.5 border-l border-line py-2 text-primary hover:bg-canvas-soft disabled:pointer-events-none disabled:opacity-45"
        >
          Kunjungi toko 3D
        </button>
      </div>
    </li>
  );
}

function Waveform({ recorder }: { recorder: Pick<VoiceRecorder, "level" | "elapsedMs"> }) {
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
  /** Kunci input chat/kartu saat animasi otomatis 3D sedang berjalan. */
  interactionLocked?: boolean;
}

/** Tombol melayang Virty beserta panel chat, mikrofon, dan lampiran foto. */
export function VirtyWidget({
  getContext,
  canManageProducts = false,
  anchorClassName = "bottom-5 right-5",
  interactionLocked = false,
}: VirtyWidgetProps) {
  const router = useRouter();
  const { resolvedTheme, setTheme, reducedMotion } = useTheme();
  const audio = useBoutiqueAudioContext();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<VirtyStatus | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<Mode>("idle");
  const [photo, setPhoto] = useState<PendingPhoto | null>(null);
  // Foto mentah menunggu dipotong sebelum diekstrak & diunggah.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [autoSend, setAutoSend] = useState(true);
  const [speakReplies, setSpeakReplies] = useState(false);
  // Jawaban yang sedang mengalir (streaming): teks bertahap + tool yang berjalan.
  const [streamText, setStreamText] = useState("");
  const [streamTools, setStreamTools] = useState<string[]>([]);
  // true bila STT server tidak tersedia (GROQ_API_KEY kosong / kuota habis):
  // mikrofon memakai Web Speech API browser.
  const [webSpeechFallback, setWebSpeechFallback] = useState(false);
  const recorderRef = useRef<VoiceRecorder | WebSpeechRecorder | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef<() => void>(() => undefined);

  const promptsVisible = status?.chat === true && mode === "idle" && entries.length < 2;
  const tourSteps = useMemo(
    () => buildVirtyTourSteps({ canManageProducts, hasPrompts: promptsVisible }),
    [canManageProducts, promptsVisible],
  );
  const tour = useSpotlightTour({
    storageKey: VIRTY_TOUR_KEY,
    steps: tourSteps,
    activeAllowed: open,
    autoStart: true,
    autoStartDelayMs: 360,
    blocked: Boolean(cropFile) || preparingPhoto,
    syncDeps: [open, promptsVisible, mode, Boolean(photo)],
  });

  useEffect(() => {
    const local = loadEntries();
    setEntries(local);
    setAutoSend(window.localStorage.getItem(AUTO_SEND_KEY) !== "0");
    setSpeakReplies(window.localStorage.getItem(SPEAK_KEY) === "1");
    // Tab/perangkat baru: tampilkan riwayat tersimpan dari server (teks saja;
    // kartu lama tidak disimpan). Riwayat lokal yang lebih kaya tetap menang.
    if (local.length === 0) {
      void fetchVirtyHistory().then((turns) => {
        if (turns.length === 0) return;
        setEntries((current) =>
          current.length > 0
            ? current
            : turns.slice(-MAX_STORED).map((turn) => ({ id: newId(), role: turn.role, text: turn.text })),
        );
      });
    }
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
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
  }, [entries, mode, streamText, streamTools]);

  // Mikrofon wajib mati bila panel ditutup atau komponen dilepas.
  useEffect(() => {
    if (!open && recorderRef.current?.recording) {
      recorderRef.current.cancel();
      setMode("idle");
    }
  }, [open]);
  useEffect(() => () => recorderRef.current?.cancel(), []);

  // Hapus riwayat di server dan lokal atas permintaan pengguna (audit #10).
  const clearHistory = useCallback(async () => {
    const ok = await clearVirtyHistory();
    if (!ok) {
      setNotice("Riwayat belum bisa dihapus. Coba lagi sebentar lagi.");
      return;
    }
    setEntries([]);
    setNotice(null);
  }, []);

  const applyReply = useCallback(
    (reply: VirtyReply) => {
      setStreamText("");
      setStreamTools([]);
      // Foto dilepas hanya setelah benar-benar dipakai (produk dibuat / foto
      // diganti), sehingga "buat produk dari foto tadi" tetap bisa menyusul.
      if (reply.attachment_consumed) setPhoto(null);
      if (speakReplies) speakReply(reply.reply);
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
          redeem: reply.confirm_redeem,
        },
      ]);
      // Bila Virty langsung memindahkan pengguna ke toko lain di giliran yang sama,
      // abaikan EXIT_STORE agar tidak balapan mengarah ke /dashboard.
      const hasDirectStoreNav = reply.ui_actions.some(
        (item) => item.type === "VISIT_STORE" || item.type === "TRY_ON" || item.type === "OPEN_PAGE",
      );
      const releasePointerLock = () => {
        if (typeof document !== "undefined" && document.pointerLockElement) {
          document.exitPointerLock?.();
        }
      };
      for (const action of reply.ui_actions) {
        if (action.type === "EXIT_STORE" && hasDirectStoreNav) continue;
        if (action.type === "SET_THEME") {
          if (action.themeMode === "light" || action.themeMode === "dark") {
            setTheme(action.themeMode);
          } else {
            setTheme(resolvedTheme === "dark" ? "light" : "dark");
          }
          continue;
        }
        if (action.type === "CONTROL_AUDIO") {
          if (action.audioOp === "on") void audio.start(false);
          else if (action.audioOp === "off") audio.stop(true);
          else audio.toggle();
          continue;
        }
        if (action.type === "CONTROL_TOUR" && action.tourOp) {
          const target = action.tourTarget === "virty" ? "virty" : "page";
          if (action.tourOp === "start" && target === "page") {
            // Tutup panel chat sebentar agar spotlight panduan halaman terlihat penuh.
            setOpen(false);
            window.setTimeout(() => controlSpotlightTour("start", "page"), 120);
          } else {
            controlSpotlightTour(action.tourOp, target);
          }
          continue;
        }
        if (runVirtyAction(action)) continue;
        // Halaman aktif tidak menangani aksi ini: widget yang berpindah halaman.
        switch (action.type) {
          case "VISIT_STORE":
            if (action.storeName) {
              releasePointerLock();
              router.push(`/simulation/${storeSlug(action.storeName)}`);
            }
            break;
          case "STORE_CREATED":
          case "SHOW_STORE_ON_MAP":
            if (action.storeId) {
              releasePointerLock();
              setPendingMapFocus(action.storeId);
              router.push("/dashboard");
            }
            break;
          case "EXIT_STORE":
            releasePointerLock();
            router.push("/dashboard");
            break;
          case "STORE_UPDATED":
          case "STORE_DELETED":
            // Halaman aktif tidak menangani pembaruan toko: kembali ke peta
            // yang memuat ulang daftar toko saat mount.
            releasePointerLock();
            router.push("/dashboard");
            break;
          case "ADD_TO_CART":
            // Diucapkan di luar toko atau untuk toko lain: antrekan aksinya, lalu
            // antar pengguna ke toko produk itu; halaman toko menjalankannya.
            if (action.storeName) {
              releasePointerLock();
              queueVirtyAction(action);
              router.push(`/simulation/${storeSlug(action.storeName)}`);
            }
            break;
          case "OPEN_PAGE":
            releasePointerLock();
            if (action.page === "orders" && action.orderCode) {
              router.push(`/pesanan/${encodeURIComponent(action.orderCode)}`);
            } else if (action.page) {
              router.push(VIRTY_PAGE_PATHS[action.page]);
            }
            break;
          case "EXIT_TRYON":
            releasePointerLock();
            router.push(action.storeName ? `/simulation/${storeSlug(action.storeName)}` : "/dashboard");
            break;
          case "TRY_ON":
            if (action.storeName) {
              releasePointerLock();
              const slug = storeSlug(action.storeName);
              const params = new URLSearchParams();
              if (action.storeId) params.set("toko", action.storeId);
              if (action.productId) params.set("wear", action.productId);
              const qs = params.toString();
              const targetMode = action.productId ? "camera" : "photo";
              router.push(`/simulation/${slug}/tryon/${targetMode}${qs ? `?${qs}` : ""}`);
            }
            break;
          case "UPLOAD_TRYON_PHOTO":
            if (action.storeName) {
              releasePointerLock();
              const slug = storeSlug(action.storeName);
              const params = new URLSearchParams({ upload: "1" });
              if (action.storeId) params.set("toko", action.storeId);
              router.push(`/simulation/${slug}/tryon/photo?${params.toString()}`);
            }
            break;
          case "FOCUS_PRODUCT":
            if (action.storeName) {
              releasePointerLock();
              queueVirtyAction(action);
              router.push(`/simulation/${storeSlug(action.storeName)}`);
            }
            break;
          case "LOGOUT":
            // Ditangani widget (bukan halaman) karena sesi harus ditutup dari
            // halaman mana pun Virty sedang berada.
            void (async () => {
              try {
                const { error } = await createClient().auth.signOut();
                if (error) throw error;
                try {
                  window.sessionStorage.removeItem(STORAGE_KEY);
                } catch {
                  // Penyimpanan diblokir: riwayat hilang saat tab ditutup.
                }
                // Navigasi penuh (bukan router Next) membuang cache router
                // klien, sehingga tombol back tidak menampilkan halaman
                // terautentikasi dari cache. Guard bfcache menangani sisanya.
                window.location.replace("/login");
              } catch {
                setNotice("Sesi belum dapat ditutup. Coba lagi");
              }
            })();
            break;
        }
      }
    },
    [router, speakReplies, resolvedTheme, setTheme, audio],
  );

  const buildContext = useCallback(
    (): VirtyContext => ({
      ...getContext(),
      theme: resolvedTheme,
      audio_playing: audio.playing,
    }),
    [getContext, resolvedTheme, audio.playing],
  );

  const send = useCallback(
    async (raw: string) => {
      const message = raw.trim();
      if (!message) return;
      const attached = photo;
      const history = entries
        .filter((entry) => !entry.failed && entry.text)
        .slice(-HISTORY_MESSAGES)
        .map((entry) => ({ role: entry.role, text: entry.text }));
      setEntries((current) => [
        ...current,
        { id: newId(), role: "user", text: message, photoColor: attached?.attachment.primary_color },
      ]);
      setDraft("");
      setNotice(null);
      setMode("thinking");
      setStreamText("");
      setStreamTools([]);
      const input = { message, history, context: buildContext(), attachment: attached?.attachment };
      let receivedEvent = false;
      try {
        const reply = await streamVirtyMessage(input, (event) => {
          if (event.type === "delta" && event.text) {
            receivedEvent = true;
            setStreamText((current) => current + event.text);
          } else if (event.type === "tool" && event.tool) {
            // Tool sudah berjalan di server sejak event ini tiba. Jangan pernah
            // mengulang pesan lewat /chat setelahnya: aksi tulis (buat produk,
            // ubah stok, keranjang) bisa tereksekusi dua kali.
            receivedEvent = true;
            const tool = event.tool;
            setStreamTools((current) => (current.includes(tool) ? current : [...current, tool]));
          }
        });
        applyReply(reply);
      } catch (reason: unknown) {
        // Fallback hanya bila belum ada kejadian apa pun dari server (mis. SSE
        // ditolak proxy). Bila tool/teks sudah sempat tiba, mengulang /chat
        // akan menjalankan ulang giliran yang sama di server.
        if (!receivedEvent) {
          try {
            applyReply(await sendVirtyMessage(input));
            return;
          } catch (fallbackReason: unknown) {
            setStreamText("");
            setStreamTools([]);
            setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(fallbackReason), failed: true }]);
            return;
          }
        }
        setStreamText("");
        setStreamTools([]);
        setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(reason), failed: true }]);
      } finally {
        setMode("idle");
      }
    },
    [applyReply, entries, buildContext, photo],
  );

  const confirmDelete = async (entryId: string, pending: VirtyPendingDelete) => {
    setEntries((current) => current.map((entry) => (entry.id === entryId ? { ...entry, confirm: undefined } : entry)));
    setMode("thinking");
    try {
      const context = buildContext();
      let reply: VirtyReply;
      if (pending.kind === "store_purge") {
        reply = await confirmVirtyPurgeStore(pending.store_id, context);
      } else if (pending.kind === "store") {
        reply = await confirmVirtyStoreDelete(pending.store_id, context);
      } else if (pending.kind === "products") {
        reply = await confirmVirtyDeletes((pending.products ?? []).map((item) => item.product_id), context);
      } else {
        reply = await confirmVirtyDelete(pending.product_id ?? "", context);
      }
      applyReply(reply);
    } catch (reason: unknown) {
      setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(reason), failed: true }]);
    } finally {
      setMode("idle");
    }
  };

  const cancelDelete = (entryId: string, pending: VirtyPendingDelete) => {
    const text =
      pending.kind === "store_purge"
        ? `Oke, toko ${pending.store_name ?? "kamu"} tidak jadi dihapus permanen — masih utuh.`
        : pending.kind === "store"
          ? `Oke, toko ${pending.store_name ?? "kamu"} tetap aktif.`
          : pending.kind === "products"
            ? `Oke, ${pending.products?.length ?? 0} produk tetap di rak.`
            : `Oke, ${pending.product_name} tetap di rak.`;
    setEntries((current) => [
      ...current.map((entry) => (entry.id === entryId ? { ...entry, confirm: undefined } : entry)),
      { id: newId(), role: "assistant", text },
    ]);
  };

  const confirmRedeem = async (entryId: string, pending: VirtyPendingRedeem) => {
    setEntries((current) => current.map((entry) => (entry.id === entryId ? { ...entry, redeem: undefined } : entry)));
    setMode("thinking");
    try {
      applyReply(await confirmVirtyRedeem(pending.code, buildContext()));
    } catch (reason: unknown) {
      setEntries((current) => [...current, { id: newId(), role: "assistant", text: errorText(reason), failed: true }]);
    } finally {
      setMode("idle");
    }
  };

  const cancelRedeem = (entryId: string, pending: VirtyPendingRedeem) => {
    setEntries((current) => [
      ...current.map((entry) => (entry.id === entryId ? { ...entry, redeem: undefined } : entry)),
      { id: newId(), role: "assistant", text: `Oke, voucher ${pending.code} belum ditukar dan tetap aktif.` },
    ]);
  };

  const stopRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder?.recording) return;
    setMode("transcribing");
    try {
      let text: string;
      if (recorder instanceof WebSpeechRecorder) {
        text = await recorder.stop();
      } else {
        const audio = await recorder.stop();
        try {
          text = await transcribe(audio);
        } catch (reason: unknown) {
          const outage =
            (reason instanceof ApiError && [429, 502, 503, 504].includes(reason.status)) || reason instanceof TypeError;
          if (outage && isWebSpeechSupported()) {
            setWebSpeechFallback(true);
            throw new RecorderError("Transkripsi server sedang tidak tersedia. Virty beralih ke suara browser — tekan mic dan bicara lagi, ya.");
          }
          throw reason;
        }
      }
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
    const recorder = serverSttReady
      ? new VoiceRecorder(() => stopRef.current())
      : new WebSpeechRecorder(() => stopRef.current());
    recorderRef.current = recorder;
    try {
      await recorder.start();
      setMode("listening");
    } catch (reason: unknown) {
      recorder.cancel();
      recorderRef.current = null;
      setNotice(errorText(reason));
    }
  };

  const attachPhoto = async (file: File) => {
    setNotice(null);
    setPreparingPhoto(true);
    try {
      const extraction = await extractGarmentImage(file, "auto");
      const [texture, photo] = await Promise.all([
        extraction.patternTexture && isApiEnabled() ? uploadImage("fabric-textures", extraction.patternTexture) : Promise.resolve(null),
        // Foto asli wajib untuk create_product: warna/motif 3D dan panel detail memakai foto ini.
        uploadImage("product-photos", await prepareImageFile(file)),
      ]);
      setPhoto({
        preview: URL.createObjectURL(file),
        attachment: {
          primary_color: extraction.primaryColor,
          secondary_color: extraction.secondaryColor,
          texture_mode: texture ? extraction.textureMode : "plain",
          pattern_texture_url: texture,
          color_name: describeColor(extraction.primaryColor),
          image_url: photo,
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

  const busy = mode !== "idle" || interactionLocked;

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
  const serverSttReady = status?.stt === true && isRecordingSupported() && !webSpeechFallback;
  const micReady = serverSttReady || (chatReady && isWebSpeechSupported());
  const statusLine =
    interactionLocked
      ? "Menjalankan animasi otomatis…"
      : mode === "listening"
        ? "Mendengarkan…"
        : mode === "transcribing"
          ? "Menyalin suaramu…"
          : mode === "thinking"
            ? "Memeriksa database…"
            : "Siap membantu";
  const prompts = canManageProducts ? [...COMMON_PROMPTS, ...OWNER_PROMPTS] : COMMON_PROMPTS;
  const recorder = recorderRef.current;

  return (
    <>
      <div className={cn("pointer-events-none fixed z-40 flex flex-col items-end gap-3", anchorClassName)}>
      {open ? (
        <section
          role="dialog"
          aria-label="Obrolan dengan Virty"
          className="pointer-events-auto flex h-[min(600px,calc(100dvh-9rem))] w-[min(380px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-2xl"
        >
          <header data-tour="virty-header" className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-full border border-line bg-sky/20",
                mode === "listening" && "ring-2 ring-danger/40",
              )}
            >
              <VirtyHeadImage className="size-8" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-semibold leading-tight">Virty</p>
              <p className="text-xs text-muted" aria-live="polite">
                {statusLine}
              </p>
            </div>
            <button
              type="button"
              onClick={tour.restart}
              disabled={interactionLocked}
              className="rounded-lg p-1.5 text-muted transition-colors hover:bg-canvas-soft hover:text-ink disabled:pointer-events-none disabled:opacity-40"
              aria-label="Panduan panel Virty"
              title="Panduan panel Virty"
            >
              <HelpCircle className="size-4" aria-hidden="true" />
            </button>
            {entries.length > 0 ? (
              <button
                type="button"
                onClick={() => void clearHistory()}
                className="rounded-lg p-1.5 text-muted transition-colors hover:bg-canvas-soft hover:text-ink"
                aria-label="Hapus riwayat obrolan Virty"
                title="Hapus riwayat obrolan"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            ) : null}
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
                <p className="font-medium">Halo, aku Virty</p>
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
                        <StoreCard key={store.id} store={store} disabled={interactionLocked} />
                      ))}
                    </ul>
                  ) : null}
                  {entry.products?.length ? (
                    <ul className="space-y-2">
                      {entry.products.map((product) => (
                        <ProductCard key={product.id} product={product} disabled={interactionLocked} />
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
                  {entry.redeem ? (
                    <ConfirmRedeem
                      pending={entry.redeem}
                      disabled={busy}
                      onConfirm={(pending) => void confirmRedeem(entry.id, pending)}
                      onCancel={(pending) => cancelRedeem(entry.id, pending)}
                    />
                  ) : null}
                </div>
              ),
            )}
            {mode === "thinking" ? (
              streamText || streamTools.length ? (
                <div className="space-y-2">
                  {streamTools.length ? (
                    <ul className="flex flex-wrap gap-1.5">
                      {streamTools.map((tool) => (
                        <li key={tool} className="inline-flex items-center gap-1 rounded-md bg-ice px-2 py-0.5 text-[11px] font-medium text-navy">
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                          {TOOL_LABELS[tool] ?? tool}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {streamText ? (
                    <p className="max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md bg-canvas-soft px-3.5 py-2 text-sm">
                      {streamText}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="inline-flex items-center gap-2 text-sm text-muted">
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Virty sedang mencari…
                </p>
              )
            ) : null}
          </div>

          {chatReady && !busy && entries.length < 2 ? (
            <div data-tour="virty-prompts" className="flex gap-1.5 overflow-x-auto px-4 pb-2">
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

          <form data-tour="virty-composer" onSubmit={submit} className="flex items-end gap-1.5 border-t border-line p-2.5">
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
                        if (!file) return;
                        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
                          setNotice("Format foto harus JPEG, PNG, atau WebP.");
                          return;
                        }
                        if (file.size > 10 * 1024 * 1024) {
                          setNotice("Ukuran foto maksimal 10 MiB.");
                          return;
                        }
                        setNotice(null);
                        setCropFile(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      disabled={!chatReady || busy || preparingPhoto}
                      className="rounded-lg p-2 text-muted transition-colors hover:text-primary disabled:opacity-40"
                      aria-label="Lampirkan foto pakaian"
                      title="Lampirkan foto pakaian (bisa dipotong)"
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
                  disabled={!chatReady || interactionLocked}
                  placeholder={
                    interactionLocked
                      ? "Menunggu animasi selesai…"
                      : mode === "transcribing"
                        ? "Menyalin suara…"
                        : "Tanya Virty…"
                  }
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
          {chatReady && typeof window !== "undefined" && "speechSynthesis" in window ? (
            <label className="flex items-center gap-2 px-4 pb-2.5 text-[11px] text-muted">
              <input
                type="checkbox"
                checked={speakReplies}
                onChange={(event) => {
                  setSpeakReplies(event.target.checked);
                  window.localStorage.setItem(SPEAK_KEY, event.target.checked ? "1" : "0");
                  if (!event.target.checked) window.speechSynthesis.cancel();
                }}
                className="accent-[#4169E1]"
              />
              Bacakan jawaban Virty
            </label>
          ) : null}
        </section>
      ) : null}

      <button
        type="button"
        data-tour="virty-launcher"
        onClick={() => setOpen((value) => !value)}
        className="virty-launcher-trigger pointer-events-auto focus-visible:outline-none"
        data-float={!reducedMotion && !open}
        aria-label={open ? "Tutup chat Virty" : "Tanya Virty"}
        aria-expanded={open}
      >
        <VirtyGaze reduced={reducedMotion} />
        <span className="virty-launcher-label">
          <span
            className="virty-launcher-dot"
            data-state={mode === "listening" ? "listening" : mode === "idle" ? "idle" : "busy"}
            aria-hidden="true"
          />
          <span>{open ? "Tutup chat" : mode === "listening" ? "Mendengarkan…" : "Tanya Virty"}</span>
        </span>
      </button>
      </div>

      {cropFile ? (
        <ImageCropper
          file={cropFile}
          aspect={4 / 3}
          kicker="Potong foto produk"
          title="Potong foto produk"
          hint="Geser dan zoom foto agar produk pas di bingkai 4:3. Setelah dipakai, Virty membaca warna & motif dari area ini dan foto tampil di panel detail produk."
          onCancel={() => setCropFile(null)}
          onConfirm={(cropped) => {
            setCropFile(null);
            void attachPhoto(cropped);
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
    </>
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
  const count = pending.products?.length ?? 0;
  const purge = pending.kind === "store_purge";
  return (
    <div className="rounded-lg border border-danger p-3 text-sm">
      {purge ? (
        <div>
          <p>
            Hapus <span className="font-semibold">PERMANEN</span> toko{" "}
            <span className="font-semibold">{pending.store_name}</span>?
          </p>
          <p className="mt-1 text-xs text-muted">
            Produk dan ulasannya ikut terhapus dan <span className="font-semibold">tidak bisa dipulihkan</span>. Kalau hanya ingin
            menyembunyikannya, pilih &quot;Nonaktifkan&quot; saja.
          </p>
        </div>
      ) : pending.kind === "store" ? (
        <p>
          Nonaktifkan toko <span className="font-semibold">{pending.store_name}</span>? Toko hilang dari peta; riwayat pesanan tetap
          tersimpan.
        </p>
      ) : pending.kind === "products" ? (
        <div>
          <p>
            Hapus <span className="font-semibold">{count} produk</span> ini dari rak tokomu?
          </p>
          <ul className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto text-xs text-muted">
            {(pending.products ?? []).map((item) => (
              <li key={item.product_id} className="truncate">
                · {item.product_name}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p>
          Hapus <span className="font-semibold">{pending.product_name}</span> dari rak tokomu?
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onConfirm(pending)}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />{" "}
          {purge ? "Ya, hapus permanen" : pending.kind === "store" ? "Ya, nonaktifkan" : "Ya, hapus"}
        </button>
        <button type="button" onClick={() => onCancel(pending)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold">
          Batal
        </button>
      </div>
    </div>
  );
}

function ConfirmRedeem({
  pending,
  disabled,
  onConfirm,
  onCancel,
}: {
  pending: VirtyPendingRedeem;
  disabled: boolean;
  onConfirm: (pending: VirtyPendingRedeem) => void;
  onCancel: (pending: VirtyPendingRedeem) => void;
}) {
  return (
    <div className="rounded-lg border border-primary p-3 text-sm">
      <p>
        Tukar voucher <span className="font-semibold">{pending.code}</span>
        {pending.store_name ? ` untuk toko ${pending.store_name}` : ""}? Penukaran{" "}
        <span className="font-semibold">sekali pakai dan tidak bisa dibatalkan</span> — pastikan barang sudah diserahkan ke pembeli.
      </p>
      <p className="mt-1 text-xs text-muted">
        Pesanan {pending.order_code || "-"} · total {formatRupiah(pending.total)}
      </p>
      {pending.items?.length ? (
        <ul className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto text-xs text-muted">
          {pending.items.map((item, index) => (
            <li key={`${item.name}-${index}`} className="truncate">
              · {item.name} x{item.quantity}
              {item.size ? ` (${item.size})` : ""}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onConfirm(pending)}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Check className="size-3.5" aria-hidden="true" /> Ya, tukar voucher
        </button>
        <button type="button" onClick={() => onCancel(pending)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold">
          Batal
        </button>
      </div>
    </div>
  );
}
