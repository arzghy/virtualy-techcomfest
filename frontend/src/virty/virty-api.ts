import { useEffect, useRef } from "react";
import { apiRequest, isApiEnabled } from "@/lib/api-client";
import type { GarmentCategoryId } from "@/store3d/catalog";

/** Bentuk respons POST /api/v1/virty/chat (lihat backend/internal/virty/models.go). */
export interface VirtyProductCard {
  id: string;
  store_id: string;
  store_name: string;
  name: string;
  category: GarmentCategoryId;
  price: number;
  discount_percent: number;
  final_price: number;
  sizes: string[];
  color_name: string;
  primary_color: string;
  stock: number;
}

export interface VirtyStoreCard {
  id: string;
  name: string;
  image_url: string | null;
  address: string;
  latitude: number;
  longitude: number;
  distance_km?: number;
  rating_avg: number;
  rating_count: number;
  product_count: number;
}

export interface VirtyServerAction {
  type: "REFRESH_3D_STORE";
  storeId: string;
  focusCategory?: GarmentCategoryId;
}

export interface VirtyPendingDelete {
  product_id: string;
  product_name: string;
  store_id: string;
}

export interface VirtyReply {
  reply: string;
  executed_tools: string[];
  cards: { products: VirtyProductCard[]; stores: VirtyStoreCard[] };
  ui_actions: VirtyServerAction[];
  confirm_delete?: VirtyPendingDelete;
}

export interface VirtyContext {
  active_view: "dashboard" | "store";
  active_store_id?: string;
  user_lat?: number;
  user_lng?: number;
}

export interface VirtyAttachment {
  primary_color: string;
  secondary_color: string;
  texture_mode: "plain" | "pattern" | "front";
  pattern_texture_url: string | null;
  color_name: string;
}

export interface VirtyTurn {
  role: "user" | "assistant";
  text: string;
}

export interface VirtyStatus {
  chat: boolean;
  stt: boolean;
}

const DISABLED: VirtyStatus = { chat: false, stt: false };

/** Fitur Virty yang aktif di server; tanpa API keduanya dianggap mati. */
export async function getVirtyStatus(): Promise<VirtyStatus> {
  if (!isApiEnabled()) return DISABLED;
  try {
    const payload = (await apiRequest("/virty/status")) as Partial<VirtyStatus> | null;
    return { chat: Boolean(payload?.chat), stt: Boolean(payload?.stt) };
  } catch {
    return DISABLED;
  }
}

export async function sendVirtyMessage(input: {
  message: string;
  history: VirtyTurn[];
  context: VirtyContext;
  attachment?: VirtyAttachment | null;
}): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { ...input, attachment: input.attachment ?? null },
  })) as VirtyReply;
}

/** Penghapusan produk hanya dijalankan lewat tombol ini, bukan oleh model. */
export async function confirmVirtyDelete(productId: string, context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_delete_product_id: productId, context },
  })) as VirtyReply;
}

export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  const extension = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", audio, `rekaman.${extension}`);
  const payload = (await apiRequest("/virty/stt", { method: "POST", auth: true, body: form })) as { text?: string } | null;
  return payload?.text?.trim() ?? "";
}

// Action bridge -----------------------------------------------------------------

/** Aksi dari widget ke peta Mapbox atau toko 3D yang sedang terbuka. */
export type VirtyAction =
  | VirtyServerAction
  | { type: "SHOW_STORE_ON_MAP"; storeId: string; latitude: number; longitude: number }
  | { type: "VISIT_STORE"; storeId: string; storeName: string }
  | { type: "FOCUS_PRODUCT"; storeId: string; storeName: string; category: GarmentCategoryId };

const EVENT = "virty:action";

type Envelope = { action: VirtyAction; handled: boolean };

/**
 * Halaman mendaftarkan penanganan aksi Virty. Kembalikan `true` bila aksi sudah
 * ditangani di halaman ini, sehingga widget tidak perlu berpindah halaman.
 */
export function useVirtyActions(handler: (action: VirtyAction) => boolean | void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const listener = (event: Event) => {
      const envelope = (event as CustomEvent<Envelope>).detail;
      if (ref.current(envelope.action)) envelope.handled = true;
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, []);
}

/** Mengirim aksi ke halaman aktif dan melaporkan apakah ada yang menanganinya. */
export function runVirtyAction(action: VirtyAction): boolean {
  const envelope: Envelope = { action, handled: false };
  window.dispatchEvent(new CustomEvent<Envelope>(EVENT, { detail: envelope }));
  return envelope.handled;
}

export const TOOL_LABELS: Record<string, string> = {
  search_products: "Mencari di database produk",
  search_stores: "Mencari toko",
  get_store_detail: "Membuka profil toko",
  get_product_detail: "Membuka detail produk",
  get_project_database_summary: "Merangkum database",
  get_my_store_products: "Memeriksa produk tokomu",
  create_product: "Menambah produk & rak 3D",
  update_product: "Memperbarui produk & rak 3D",
  bulk_update_my_products: "Memperbarui banyak produk",
  delete_product: "Menurunkan produk dari rak",
};
