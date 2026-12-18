import { ApiError, apiRequest, isApiEnabled } from "@/lib/api-client";

export type OrderStatus = "pending" | "paid" | "failed" | "cancelled" | "expired" | "refunded";
export type VoucherStatus = "active" | "redeemed" | "expired" | "cancelled";

export interface OrderLine {
  product_id: string;
  product_name: string;
  category: number;
  selected_size: string | null;
  selected_color: string | null;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  final_unit_price: number;
  line_total: number;
}

export interface OrderVoucher {
  code: string;
  status: VoucherStatus;
  /** Isi QR; hanya dikirim ke pembeli pemilik voucher. */
  qr?: string;
  issued_at: string;
  expires_at: string | null;
  redeemed_at: string | null;
}

export interface Order {
  code: string;
  user_id: string;
  buyer_name: string;
  status: OrderStatus;
  recipient_name?: string | null;
  /** Nomor WhatsApp format 62xxxxxxxxxx. */
  recipient_phone?: string | null;
  buyer_note?: string | null;
  fulfillment?: "pickup";
  store: {
    id: string;
    owner_id: string;
    name: string;
    address: string;
    image_url: string | null;
    latitude: number;
    longitude: number;
  };
  items: OrderLine[];
  subtotal: number;
  discount_total: number;
  total: number;
  payment_method: string | null;
  paid_at: string | null;
  expires_at: string | null;
  created_at: string;
  snap_token?: string | null;
  snap_redirect_url?: string | null;
  voucher: OrderVoucher | null;
}

const CLIENT_KEY = (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? "").trim();
const IS_PRODUCTION = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true";

/** Mode uji Midtrans: pembayaran diselesaikan lewat simulator, bukan bank sungguhan. */
export function isSandboxPayment(): boolean {
  return isPaymentEnabled() && !IS_PRODUCTION;
}

/** Checkout aktif bila Go API dan client key Midtrans sama-sama dikonfigurasi. */
export function isPaymentEnabled(): boolean {
  return isApiEnabled() && CLIENT_KEY !== "";
}

function orderFrom(payload: unknown): Order {
  const order = (payload as { order?: Order } | null)?.order;
  if (!order || typeof order.code !== "string") throw new ApiError("Respons server tidak sesuai format pesanan.", 502);
  return order;
}

function ordersFrom(payload: unknown): Order[] {
  const orders = (payload as { orders?: Order[] } | null)?.orders;
  return Array.isArray(orders) ? orders : [];
}

export interface CheckoutContact {
  recipientName: string;
  phone: string;
  note?: string;
}

export async function checkoutCart(
  storeId: string,
  lines: ReadonlyArray<{ productId: string; quantity: number; color?: string; size?: string }>,
  contact: CheckoutContact,
): Promise<Order> {
  const payload = await apiRequest("/orders/checkout", {
    method: "POST",
    auth: true,
    body: {
      store_id: storeId,
      items: lines.map((line) => ({
        product_id: line.productId,
        quantity: line.quantity,
        selected_color: line.color ?? null,
        selected_size: line.size ?? null,
      })),
      contact: { recipient_name: contact.recipientName, phone: contact.phone, note: contact.note ?? "" },
    },
  });
  return orderFrom(payload);
}

export async function listMyOrders(): Promise<Order[]> {
  return ordersFrom(await apiRequest("/orders", { auth: true }));
}

export async function getOrder(code: string): Promise<Order> {
  return orderFrom(await apiRequest(`/orders/${encodeURIComponent(code)}`, { auth: true }));
}

export async function syncOrderStatus(code: string): Promise<Order> {
  return orderFrom(await apiRequest(`/orders/${encodeURIComponent(code)}/sync-status`, { method: "POST", auth: true }));
}

export async function listStoreOrders(storeId: string): Promise<Order[]> {
  return ordersFrom(await apiRequest(`/stores/${encodeURIComponent(storeId)}/orders`, { auth: true }));
}

export async function verifyVoucher(code: string): Promise<{ order: Order; canRedeem: boolean }> {
  const payload = await apiRequest("/vouchers/verify", { method: "POST", auth: true, body: { code } });
  return { order: orderFrom(payload), canRedeem: (payload as { can_redeem?: boolean }).can_redeem === true };
}

export async function redeemVoucher(code: string): Promise<Order> {
  return orderFrom(await apiRequest("/vouchers/redeem", { method: "POST", auth: true, body: { code } }));
}

// Midtrans Snap ---------------------------------------------------------------------

export type SnapResult = "success" | "pending" | "error" | "closed";

interface SnapWindow extends Window {
  snap?: {
    pay: (
      token: string,
      options: {
        onSuccess?: () => void;
        onPending?: () => void;
        onError?: () => void;
        onClose?: () => void;
      },
    ) => void;
  };
}

let snapLoader: Promise<void> | null = null;

function loadSnap(): Promise<void> {
  const snapWindow = window as SnapWindow;
  if (snapWindow.snap) return Promise.resolve();
  if (snapLoader) return snapLoader;
  snapLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = IS_PRODUCTION
      ? "https://app.midtrans.com/snap/snap.js"
      : "https://app.sandbox.midtrans.com/snap/snap.js";
    script.dataset.clientKey = CLIENT_KEY;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      snapLoader = null;
      script.remove();
      reject(new Error("Halaman pembayaran Midtrans gagal dimuat. Periksa koneksi lalu coba lagi."));
    };
    document.head.appendChild(script);
  });
  return snapLoader;
}

/** Membuka popup Snap di halaman yang sama dan menunggu pembeli selesai atau menutupnya. */
export async function openSnap(token: string): Promise<SnapResult> {
  await loadSnap();
  const snap = (window as SnapWindow).snap;
  if (!snap) throw new Error("Midtrans Snap tidak tersedia di browser ini.");
  return new Promise<SnapResult>((resolve) => {
    snap.pay(token, {
      onSuccess: () => resolve("success"),
      onPending: () => resolve("pending"),
      onError: () => resolve("error"),
      onClose: () => resolve("closed"),
    });
  });
}

// Tampilan ---------------------------------------------------------------------------

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "Menunggu pembayaran",
  paid: "Lunas",
  failed: "Gagal",
  cancelled: "Dibatalkan",
  expired: "Kedaluwarsa",
  refunded: "Dikembalikan",
};

export const VOUCHER_STATUS_LABEL: Record<VoucherStatus, string> = {
  active: "Siap ditukar di toko",
  redeemed: "Sudah ditukar",
  expired: "Masa berlaku habis",
  cancelled: "Dibatalkan",
};

const PAYMENT_LABEL: Record<string, string> = {
  qris: "QRIS",
  gopay: "GoPay",
  shopeepay: "ShopeePay",
  bank_transfer: "Transfer bank (VA)",
  echannel: "Mandiri Bill",
  credit_card: "Kartu kredit",
  cstore: "Gerai ritel",
};

export function paymentLabel(method: string | null): string {
  if (!method) return "-";
  return PAYMENT_LABEL[method] ?? method.replace(/_/g, " ");
}

export function formatDateTime(value: string | null): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}
