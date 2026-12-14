"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatRupiah } from "@/store3d/catalog";
import { ORDER_STATUS_LABEL, VOUCHER_STATUS_LABEL, formatDateTime, isPaymentEnabled, listMyOrders, type Order } from "@/payment/orders";
import { Notice } from "./PaymentShell";

/** Daftar "Pesanan & Voucher Saya". `limit` menampilkan pesanan terbaru saja. */
export function MyOrders({ limit }: { limit?: number } = {}) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enabled = isPaymentEnabled();

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    listMyOrders()
      .then((next) => {
        if (active) setOrders(next);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => {
      active = false;
    };
  }, [enabled]);

  if (!enabled) {
    return <Notice>Pembayaran online belum diaktifkan di server ini, jadi belum ada pesanan yang tersimpan.</Notice>;
  }
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!orders) return <Notice>Memuat pesanan…</Notice>;
  if (orders.length === 0) {
    return (
      <Notice>
        Belum ada pesanan. Kunjungi toko dari <Link href="/dashboard" className="font-semibold text-primary">peta</Link>, masukkan
        produk ke keranjang, lalu bayar di kasir.
      </Notice>
    );
  }

  return (
    <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {(limit ? orders.slice(0, limit) : orders).map((order) => {
        const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
        const label = order.voucher ? VOUCHER_STATUS_LABEL[order.voucher.status] : ORDER_STATUS_LABEL[order.status];
        return (
          <li key={order.code}>
            <Link
              href={`/pesanan/${encodeURIComponent(order.code)}`}
              className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-canvas-soft"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{order.store.name}</p>
                <p className="text-xs text-muted">
                  {formatDateTime(order.created_at)} · {itemCount} barang · {formatRupiah(order.total)}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-1 text-xs font-semibold ${
                  order.voucher?.status === "active"
                    ? "bg-emerald-600 text-white"
                    : order.status === "pending"
                      ? "bg-primary text-white"
                      : "bg-canvas-soft text-muted"
                }`}
              >
                {label}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
