"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Check, Copy, Download, MapPin, Navigation, Printer, RefreshCw, Star } from "lucide-react";
import { setPendingMapFocus } from "@/dashboard/stores";
import { formatRupiah } from "@/store3d/catalog";
import {
  ORDER_STATUS_LABEL,
  VOUCHER_STATUS_LABEL,
  formatDateTime,
  getOrder,
  openSnap,
  paymentLabel,
  syncOrderStatus,
  type Order,
} from "@/payment/orders";
import { Notice } from "./PaymentShell";

const POLL_INTERVAL_MS = 5000;
const POLL_LIMIT = 24; // sekitar dua menit setelah halaman dibuka

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

/** Resi & voucher digital satu pesanan, termasuk QR untuk ditukarkan di toko. */
export function OrderReceipt({ code }: { code: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const polls = useRef(0);

  const refresh = useCallback(
    async (sync: boolean) => {
      setChecking(true);
      try {
        const next = sync ? await syncOrderStatus(code) : await getOrder(code);
        setOrder(next);
        setError(null);
      } catch (reason: unknown) {
        setError(errorMessage(reason));
      } finally {
        setChecking(false);
      }
    },
    [code],
  );

  useEffect(() => {
    void refresh(true);
  }, [refresh]);

  // Webhook biasanya datang beberapa detik setelah bayar; cek berkala selama masih pending.
  useEffect(() => {
    if (order?.status !== "pending") return;
    const timer = window.setInterval(() => {
      polls.current += 1;
      if (polls.current > POLL_LIMIT || document.hidden) return;
      void refresh(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [order?.status, refresh]);

  const qrPayload = order?.voucher?.qr ?? null;
  useEffect(() => {
    if (!qrPayload) {
      setQr(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(qrPayload, { errorCorrectionLevel: "M", margin: 2, width: 480, color: { dark: "#1D3557", light: "#FFFFFF" } })
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        if (active) setQr(null);
      });
    return () => {
      active = false;
    };
  }, [qrPayload]);

  const continuePayment = async () => {
    if (!order?.snap_token) return;
    try {
      await openSnap(order.snap_token);
      polls.current = 0;
      await refresh(true);
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    }
  };

  const copyCode = async () => {
    if (!order?.voucher) return;
    try {
      await navigator.clipboard.writeText(order.voucher.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Kode tidak dapat disalin otomatis. Salin manual dari layar.");
    }
  };

  if (!order) {
    return error ? <Notice tone="danger">{error}</Notice> : <Notice>Memuat pesanan…</Notice>;
  }

  const voucher = order.voucher;
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${order.store.latitude},${order.store.longitude}`;
  const paid = order.status === "paid";

  return (
    <div className="space-y-5">
      {error ? <Notice tone="danger">{error}</Notice> : null}

      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
              paid ? "bg-emerald-600 text-white" : order.status === "pending" ? "bg-primary text-white" : "bg-canvas-soft text-muted"
            }`}
          >
            {paid ? "LUNAS" : ORDER_STATUS_LABEL[order.status]}
          </span>
          {voucher ? (
            <span
              className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                voucher.status === "active" ? "border-emerald-600 text-emerald-700 dark:text-emerald-400" : "border-line text-muted"
              }`}
            >
              {VOUCHER_STATUS_LABEL[voucher.status]}
              {voucher.status === "redeemed" && voucher.redeemed_at ? ` · ${formatDateTime(voucher.redeemed_at)}` : ""}
            </span>
          ) : null}
        </div>

        {order.status === "pending" ? (
          <div className="mt-4 space-y-3 text-sm">
            <p className="text-muted">
              Selesaikan pembayaran sebelum {formatDateTime(order.expires_at)}. Status berubah otomatis setelah Midtrans
              mengonfirmasi, tanpa perlu mengunggah bukti transfer.
            </p>
            <div className="flex flex-wrap gap-2 print:hidden">
              {order.snap_token ? (
                <button
                  type="button"
                  onClick={() => void continuePayment()}
                  className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Lanjutkan bayar
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  polls.current = 0;
                  void refresh(true);
                }}
                disabled={checking}
                className="inline-flex items-center gap-2 rounded-lg border border-line px-4 py-2.5 text-sm font-semibold transition-colors hover:border-primary disabled:opacity-50"
              >
                <RefreshCw className={`size-4 ${checking ? "animate-spin" : ""}`} strokeWidth={1.8} aria-hidden="true" />
                Cek status pembayaran
              </button>
            </div>
          </div>
        ) : null}

        {voucher ? (
          <div className="mt-6 grid gap-6 sm:grid-cols-[200px_1fr] sm:items-center">
            <div className="mx-auto w-[200px] rounded-xl border border-line bg-white p-2">
              {qr ? (
                // QR berupa data URL lokal, jadi next/image tidak diperlukan.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt={`QR voucher ${voucher.code}`} className="block size-full" />
              ) : (
                <div className="aspect-square animate-pulse rounded-lg bg-canvas-soft" />
              )}
            </div>
            <div className="space-y-3">
              <p className="text-xs text-muted">Kode voucher</p>
              <div className="flex items-center gap-2">
                <p className="font-display text-2xl font-semibold tracking-[0.04em] tabular-nums">{voucher.code}</p>
                <button
                  type="button"
                  onClick={() => void copyCode()}
                  className="rounded-lg border border-line p-2 text-muted transition-colors hover:border-primary hover:text-ink print:hidden"
                  aria-label="Salin kode voucher"
                >
                  {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                </button>
              </div>
              <p className="text-sm text-muted">
                Tunjukkan QR atau kode ini ke kasir {order.store.name} sebelum {formatDateTime(voucher.expires_at)}. Voucher
                hanya bisa ditukar satu kali.
              </p>
              <div className="flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-primary"
                >
                  <Printer className="size-4" strokeWidth={1.6} aria-hidden="true" /> Cetak / simpan PDF
                </button>
                {qr ? (
                  <a
                    href={qr}
                    download={`voucher-${voucher.code}.png`}
                    className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-primary"
                  >
                    <Download className="size-4" strokeWidth={1.6} aria-hidden="true" /> Simpan QR
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="rounded-xl border border-line bg-surface p-6">
        <h2 className="text-sm font-semibold">Ambil di toko</h2>
        <p className="mt-2 font-medium">{order.store.name}</p>
        <p className="text-sm text-muted">{order.store.address}</p>
        <div className="mt-3 flex flex-wrap gap-2 print:hidden">
          <Link
            href="/dashboard"
            onClick={() => setPendingMapFocus(order.store.id)}
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-primary"
          >
            <MapPin className="size-4" strokeWidth={1.6} aria-hidden="true" /> Lihat di peta
          </Link>
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-primary"
          >
            <Navigation className="size-4" strokeWidth={1.6} aria-hidden="true" /> Rute Google Maps
          </a>
          {paid ? (
            <Link
              href="/dashboard"
              onClick={() => setPendingMapFocus(order.store.id, true)}
              className="inline-flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-primary"
            >
              <Star className="size-4" strokeWidth={1.6} aria-hidden="true" /> Beri rating toko
            </Link>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Rincian pesanan</h2>
          <p className="text-xs text-muted tabular-nums">{order.code}</p>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
          <dt className="text-muted">Dibuat</dt>
          <dd className="text-right">{formatDateTime(order.created_at)}</dd>
          <dt className="text-muted">Dibayar</dt>
          <dd className="text-right">{formatDateTime(order.paid_at)}</dd>
          <dt className="text-muted">Metode</dt>
          <dd className="text-right">{paymentLabel(order.payment_method)}</dd>
        </dl>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {order.items.map((item) => (
            <li key={`${item.product_id}-${item.selected_size}-${item.selected_color}`} className="flex justify-between gap-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{item.product_name}</p>
                <p className="text-xs text-muted">
                  {[item.selected_color, item.selected_size].filter(Boolean).join(" · ") || "—"} · {item.quantity} ×{" "}
                  {formatRupiah(item.final_unit_price)}
                  {item.discount_percent > 0 ? (
                    <>
                      {" "}
                      <s>{formatRupiah(item.unit_price)}</s>
                    </>
                  ) : null}
                </p>
              </div>
              <p className="shrink-0 tabular-nums">{formatRupiah(item.line_total)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-muted">Subtotal</dt>
          <dd className="text-right tabular-nums">{formatRupiah(order.subtotal)}</dd>
          {order.discount_total > 0 ? (
            <>
              <dt className="text-muted">Hemat diskon</dt>
              <dd className="text-right tabular-nums">−{formatRupiah(order.discount_total)}</dd>
            </>
          ) : null}
          <dt className="font-semibold">Total dibayar</dt>
          <dd className="text-right font-semibold tabular-nums">{formatRupiah(order.total)}</dd>
        </dl>
      </section>
    </div>
  );
}
