import { ApiError, apiRequest } from "@/lib/api-client";

export type AnalyticsRange = 7 | 30 | 90;

export interface SalesSummary {
  revenue: number;
  paid_orders: number;
  average_order: number;
  items_sold: number;
  vouchers_redeemed: number;
  pending_orders: number;
}

export interface DailySales {
  /** Tanggal WIB, format YYYY-MM-DD. */
  date: string;
  revenue: number;
  orders: number;
}

export interface TopProductSales {
  product_id: string;
  name: string;
  /** Nomor unit kategori 1–10 (sama dengan `unit` di katalog). */
  category: number;
  quantity: number;
  revenue: number;
}

export interface SalesReport {
  days: AnalyticsRange;
  from: string;
  to: string;
  current: SalesSummary;
  previous: SalesSummary;
  daily: DailySales[];
  top_products: TopProductSales[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseSummary(value: unknown): SalesSummary {
  const raw = isRecord(value) ? value : {};
  return {
    revenue: num(raw.revenue),
    paid_orders: num(raw.paid_orders),
    average_order: num(raw.average_order),
    items_sold: num(raw.items_sold),
    vouchers_redeemed: num(raw.vouchers_redeemed),
    pending_orders: num(raw.pending_orders),
  };
}

/** Ringkasan penjualan toko; hanya pemilik toko yang diizinkan server. */
export async function loadSalesReport(storeId: string, days: AnalyticsRange): Promise<SalesReport> {
  const payload = await apiRequest(`/stores/${encodeURIComponent(storeId)}/analytics?days=${days}`, { auth: true });
  if (!isRecord(payload) || !Array.isArray(payload.daily)) {
    throw new ApiError("Respons analitik tidak sesuai format.", 502);
  }
  return {
    days,
    from: typeof payload.from === "string" ? payload.from : "",
    to: typeof payload.to === "string" ? payload.to : "",
    current: parseSummary(payload.current),
    previous: parseSummary(payload.previous),
    daily: payload.daily.filter(isRecord).map((point) => ({
      date: typeof point.date === "string" ? point.date : "",
      revenue: num(point.revenue),
      orders: num(point.orders),
    })),
    top_products: (Array.isArray(payload.top_products) ? payload.top_products : []).filter(isRecord).map((item) => ({
      product_id: typeof item.product_id === "string" ? item.product_id : "",
      name: typeof item.name === "string" ? item.name : "Produk",
      category: num(item.category),
      quantity: num(item.quantity),
      revenue: num(item.revenue),
    })),
  };
}
