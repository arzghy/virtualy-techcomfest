import { useEffect, useRef } from "react";
import { ApiError, apiRequest, apiStream, isApiEnabled } from "@/lib/api-client";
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
  image_url: string | null;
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

/** Halaman aplikasi yang bisa dibuka Virty lewat open_page. */
export type VirtyPage = "dashboard" | "orders" | "voucher" | "profile" | "home";

export const VIRTY_PAGE_PATHS: Record<VirtyPage, string> = {
  dashboard: "/dashboard",
  orders: "/pesanan",
  voucher: "/dashboard/voucher",
  profile: "/profile",
  home: "/",
};

/** Aksi yang dikirim server setelah Virty menjalankan tool (lihat UIAction di backend). */
export interface VirtyServerAction {
  type:
    | "REFRESH_3D_STORE"
    | "STORE_CREATED"
    | "STORE_UPDATED"
    | "STORE_DELETED"
    | "SHOW_STORE_ON_MAP"
    | "VISIT_STORE"
    | "APPLY_STORE_FILTERS"
    | "FOCUS_PRODUCT"
    | "ADD_TO_CART"
    | "UPDATE_CART"
    | "REMOVE_FROM_CART"
    | "CLEAR_CART"
    | "TRY_ON"
    | "EXIT_STORE"
    | "OPEN_CART"
    | "WALK_TO"
    | "OPEN_PAGE"
    | "EXIT_TRYON"
    | "REMOVE_GARMENT"
    | "LOCATE_ME"
    | "SET_MAP_VIEW"
    | "TAKE_HD_PHOTO"
    | "DOWNLOAD_PHOTO"
    | "CAMERA"
    | "SET_THEME"
    | "CONTROL_AUDIO"
    | "CONTROL_TOUR"
    | "UPLOAD_TRYON_PHOTO"
    | "LOGOUT";
  storeId: string;
  storeName?: string;
  focusCategory?: GarmentCategoryId;
  /** WALK_TO: tujuan avatar di dalam toko. */
  destination?: "rack" | "cashier" | "fitting_room" | "entrance";
  /** OPEN_PAGE: halaman aplikasi yang dibuka. */
  page?: VirtyPage;
  /** OPEN_PAGE: bila diisi bersama page="orders", buka detail pesanan /pesanan/{code}. */
  orderCode?: string;
  /** REMOVE_GARMENT: slot pakaian yang dilepas; kosong = lepas semua. */
  slot?: "top" | "bottom" | "shoes";
  latitude?: number;
  longitude?: number;
  productId?: string;
  productName?: string;
  size?: string;
  quantity?: number;
  /** APPLY_STORE_FILTERS: */
  query?: string;
  /** Nama kabupaten/kota, misal "Bogor" atau "Kota Bogor" — memindahkan peta + filter daftar. */
  region?: string;
  minRating?: number;
  sortBy?: "default" | "city_asc" | "city_desc" | "rating_desc";
  nearest?: boolean;
  clear?: boolean;
  /** SET_MAP_VIEW: tingkat zoom dan kemiringan kamera peta. */
  zoom?: number;
  pitch?: number;
  /** CAMERA: operasi kamera ruang coba. */
  cameraOp?: "on" | "off" | "flip";
  /** SET_THEME: mode tema tampilan. */
  themeMode?: "light" | "dark" | "toggle";
  /** CONTROL_AUDIO: operasi musik latar butik. */
  audioOp?: "on" | "off" | "toggle";
  /** CONTROL_TOUR: operasi & target Spotlight Onboarding Tour. */
  tourOp?: "start" | "stop" | "next" | "prev";
  tourTarget?: "page" | "virty";
}

export interface VirtyPendingProduct {
  product_id: string;
  product_name: string;
}

/** Kind: "product" (satu), "products" (massal), "store" (nonaktifkan toko,
 * bisa dipulihkan), "store_purge" (hapus toko PERMANEN, tidak bisa dibatalkan). */
export interface VirtyPendingDelete {
  kind: "product" | "products" | "store" | "store_purge";
  product_id?: string;
  product_name?: string;
  store_id: string;
  store_name?: string;
  products?: VirtyPendingProduct[];
}

/** Konfirmasi penukaran voucher (sekali pakai, tidak bisa dibatalkan). */
export interface VirtyPendingRedeem {
  code: string;
  order_code?: string;
  store_name?: string;
  total: number;
  items?: { name: string; quantity: number; size?: string }[];
}

export interface VirtyReply {
  reply: string;
  executed_tools: string[];
  cards: { products: VirtyProductCard[]; stores: VirtyStoreCard[] };
  ui_actions: VirtyServerAction[];
  confirm_delete?: VirtyPendingDelete;
  confirm_redeem?: VirtyPendingRedeem;
  /** Foto terlampir sudah dipakai (produk dibuat / foto diganti). */
  attachment_consumed?: boolean;
}

export interface VirtyCartItem {
  product_id: string;
  name: string;
  size: string;
  quantity: number;
}

export interface VirtyWornGarment {
  slot: "top" | "bottom" | "shoes";
  product_id: string;
  name: string;
}

export interface VirtyStoreFilters {
  query?: string;
  region?: string;
  min_rating?: number;
  sort_by?: string;
  nearest?: boolean;
}

export interface VirtyContext {
  active_view: "dashboard" | "store" | "tryon" | "orders" | "voucher" | "profile" | "home";
  active_store_id?: string;
  theme?: "light" | "dark";
  audio_playing?: boolean;
  user_lat?: number;
  user_lng?: number;
  cart?: VirtyCartItem[];
  worn?: VirtyWornGarment[];
  filters?: VirtyStoreFilters;
  selected_store_id?: string;
  selected_product_id?: string;
}

export interface VirtyAttachment {
  primary_color: string;
  secondary_color: string;
  texture_mode: "plain" | "pattern" | "front";
  pattern_texture_url: string | null;
  color_name: string;
  /** Foto asli produk (unggah Storage atau data URL); wajib untuk create_product. */
  image_url?: string | null;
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

export interface VirtyChatInput {
  message: string;
  history: VirtyTurn[];
  context: VirtyContext;
  attachment?: VirtyAttachment | null;
}

export async function sendVirtyMessage(input: VirtyChatInput): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { ...input, attachment: input.attachment ?? null },
  })) as VirtyReply;
}

/** Kejadian streaming SSE dari /virty/chat/stream. */
export interface VirtyStreamEvent {
  type: "tool" | "delta" | "done" | "error";
  tool?: string;
  text?: string;
  response?: VirtyReply;
  code?: string;
  message?: string;
}

/**
 * Mengirim pesan lewat streaming: onEvent dipanggil untuk tiap potongan teks
 * ("delta") dan tool yang mulai berjalan ("tool"). Mengembalikan respons lengkap
 * dari kejadian "done". Melempar ApiError bila server mengirim "error".
 */
export async function streamVirtyMessage(
  input: VirtyChatInput,
  onEvent: (event: VirtyStreamEvent) => void,
  signal?: AbortSignal,
): Promise<VirtyReply> {
  const response = await apiStream("/virty/chat/stream", { ...input, attachment: input.attachment ?? null }, signal);
  const reader = response.body?.getReader();
  if (!reader) throw new ApiError("Streaming tidak tersedia di peramban ini.", 0);
  const decoder = new TextDecoder();
  let buffer = "";
  let final: VirtyReply | null = null;
  let failure: string | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary: number;
    while ((boundary = buffer.indexOf("\n\n")) >= 0) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      for (const line of chunk.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        let event: VirtyStreamEvent;
        try {
          event = JSON.parse(data) as VirtyStreamEvent;
        } catch {
          continue;
        }
        if (event.type === "done" && event.response) final = event.response;
        else if (event.type === "error") failure = event.message ?? "Virty gagal menjawab.";
        else onEvent(event);
      }
    }
  }
  if (failure) throw new ApiError(failure, 0);
  if (!final) throw new ApiError("Virty tidak mengirim jawaban lengkap.", 0);
  return final;
}

/** Penghapusan satu produk hanya dijalankan lewat tombol ini, bukan oleh model. */
export async function confirmVirtyDelete(productId: string, context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_delete_product_id: productId, context },
  })) as VirtyReply;
}

/** Konfirmasi hapus massal beberapa produk sekaligus. */
export async function confirmVirtyDeletes(productIds: string[], context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_delete_product_ids: productIds, context },
  })) as VirtyReply;
}

/** Konfirmasi penghapusan (penonaktifan) toko. */
export async function confirmVirtyStoreDelete(storeId: string, context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_delete_store_id: storeId, context },
  })) as VirtyReply;
}

/** Konfirmasi hapus PERMANEN toko (hard delete): produk & ulasan ikut hilang,
 * tidak bisa dipulihkan. Ditolak server bila toko sudah punya riwayat pesanan. */
export async function confirmVirtyPurgeStore(storeId: string, context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_purge_store_id: storeId, context },
  })) as VirtyReply;
}

/** Penukaran voucher hanya dijalankan lewat tombol ini, bukan oleh model. */
export async function confirmVirtyRedeem(code: string, context: VirtyContext): Promise<VirtyReply> {
  return (await apiRequest("/virty/chat", {
    method: "POST",
    auth: true,
    body: { confirm_redeem_code: code, context },
  })) as VirtyReply;
}

/** Riwayat percakapan tersimpan di server (lintas sesi/perangkat). Kosong bila
 * memori server nonaktif, pengguna belum login, atau terjadi kesalahan. */
export async function fetchVirtyHistory(): Promise<VirtyTurn[]> {
  if (!isApiEnabled()) return [];
  try {
    const payload = (await apiRequest("/virty/history", { auth: true })) as { turns?: VirtyTurn[] } | null;
    return Array.isArray(payload?.turns) ? payload.turns.filter((turn) => turn && turn.text) : [];
  } catch {
    return [];
  }
}

/** Menghapus seluruh riwayat percakapan di server atas permintaan pengguna.
 * Mengembalikan true bila berhasil (atau memori server memang nonaktif). */
export async function clearVirtyHistory(): Promise<boolean> {
  if (!isApiEnabled()) return true;
  try {
    await apiRequest("/virty/history", { method: "DELETE", auth: true });
    return true;
  } catch {
    return false;
  }
}

export async function transcribe(audio: Blob): Promise<string> {
  const form = new FormData();
  const extension = audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : "webm";
  form.append("audio", audio, `rekaman.${extension}`);
  const payload = (await apiRequest("/virty/stt", { method: "POST", auth: true, body: form })) as { text?: string } | null;
  return payload?.text?.trim() ?? "";
}

// Action bridge -----------------------------------------------------------------

/** Aksi Virty: dari server (tool) maupun dari tombol kartu di widget. */
export type VirtyAction = VirtyServerAction;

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

// Antrean aksi lintas halaman: misalnya "masukkan ke keranjang" diucapkan di
// Dashboard — widget mengantar pengguna ke toko produk itu, lalu aksi
// dijalankan begitu halaman toko siap.
const PENDING_ACTION_KEY = "virtualy.virty.pendingAction";

export function queueVirtyAction(action: VirtyAction) {
  try {
    window.sessionStorage.setItem(PENDING_ACTION_KEY, JSON.stringify(action));
  } catch {
    // Penyimpanan diblokir: aksi hanya hilang saat pindah halaman.
  }
}

/** Mengambil aksi antrean bila cocok untuk toko ini (sekali pakai). */
export function consumeQueuedVirtyAction(storeId: string): VirtyAction | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_ACTION_KEY);
    if (!raw) return null;
    const action = JSON.parse(raw) as VirtyAction;
    if (action.storeId !== storeId) return null;
    window.sessionStorage.removeItem(PENDING_ACTION_KEY);
    return action;
  } catch {
    return null;
  }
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
  bulk_delete_my_products: "Menurunkan banyak produk",
  delete_product: "Menurunkan produk dari rak",
  get_sales_summary: "Menghitung penjualan tokomu",
  get_store_orders: "Memeriksa pesanan masuk",
  get_my_orders: "Memeriksa pesananmu",
  create_store: "Membuat toko baru",
  update_store: "Memperbarui profil toko",
  update_store_theme: "Mengubah tampilan toko 3D",
  delete_store: "Menghapus toko",
  restore_store: "Mengaktifkan kembali toko",
  restore_product: "Memulihkan produk",
  verify_voucher: "Memeriksa voucher",
  redeem_voucher: "Menukar voucher",
  visit_store: "Membuka toko 3D",
  show_store_on_map: "Memfokuskan peta",
  apply_store_filters: "Menyetel filter toko",
  locate_me: "Mencari lokasimu",
  set_map_view: "Menggerakkan peta",
  focus_product: "Membuka detail produk",
  walk_to: "Berjalan di dalam toko",
  add_to_cart: "Memasukkan ke keranjang",
  update_cart_item: "Mengubah jumlah keranjang",
  remove_from_cart: "Menghapus dari keranjang",
  clear_cart: "Mengosongkan keranjang",
  try_on_product: "Membuka ruang coba",
  open_cart: "Membuka keranjang",
  exit_store: "Kembali ke peta",
  open_page: "Membuka halaman",
  exit_tryon: "Kembali ke toko",
  remove_garment: "Melepas pakaian",
  take_hd_photo: "Mengambil Foto HD",
  download_photo: "Mengunduh foto",
  camera: "Mengendalikan kamera",
  set_theme: "Mengubah tema tampilan",
  control_audio: "Mengatur musik latar",
  control_tour: "Mengendalikan panduan",
  upload_tryon_photo: "Membuka unggah foto coba",
  logout: "Menutup sesi",
};
