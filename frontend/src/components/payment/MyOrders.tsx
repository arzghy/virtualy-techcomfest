"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChevronRight, Package, ShoppingBag } from "lucide-react";
import { formatRupiah } from "@/store3d/catalog";
import { ORDER_STATUS_LABEL, VOUCHER_STATUS_LABEL, formatDateTime, isPaymentEnabled, listMyOrders, type Order } from "@/payment/orders";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { ORDERS_TOUR_KEY, buildOrdersTourSteps } from "@/components/tour/account-tour-steps";
import { Notice, StatusText } from "./PaymentShell";

/** Daftar "Pesanan & Voucher Saya". `limit` menampilkan pesanan terbaru saja. */
export function MyOrders({ limit, enableTour = false }: { limit?: number; enableTour?: boolean } = {}) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enabled = isPaymentEnabled();
  const hasOrders = (orders?.length ?? 0) > 0;
  const tourSteps = useMemo(() => buildOrdersTourSteps(hasOrders), [hasOrders]);
  const tour = useSpotlightTour({
    storageKey: ORDERS_TOUR_KEY,
    steps: tourSteps,
    autoStart: enableTour,
    activeAllowed: enableTour,
    blocked: !enableTour || !enabled || orders === null || Boolean(error),
    syncDeps: [hasOrders],
  });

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

  const compact = limit !== undefined;

  if (!enabled) {
    return <Notice>Pembayaran online belum diaktifkan di server ini, jadi belum ada pesanan yang tersimpan.</Notice>;
  }
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!orders) {
    return (
      <div className="grid gap-3 sm:gap-4" role="status" aria-label="Memuat pesanan">
        {Array.from({ length: compact ? 3 : 4 }, (_, index) => (
          <div
            key={index}
            className="h-40 animate-pulse rounded-2xl border border-line bg-surface motion-reduce:animate-none"
            aria-hidden="true"
          />
        ))}
      </div>
    );
  }
  if (orders.length === 0) {
    return (
      <>
        <div className="rounded-2xl border border-dashed border-cornflower/60 bg-canvas p-5 sm:p-6">
          <span className="grid size-11 place-items-center rounded-xl bg-panel text-primary" aria-hidden="true">
            <ShoppingBag className="size-5" strokeWidth={1.6} />
          </span>
          <h2 className="mt-4 font-semibold">Belum ada pesanan</h2>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted">
            Temukan produk dari toko di peta, masukkan ke keranjang, lalu selesaikan pembayaran di kasir.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:w-auto"
          >
            Jelajahi toko di peta
            <ArrowRight className="size-4" strokeWidth={1.7} aria-hidden="true" />
          </Link>
        </div>
        {enableTour ? (
          <SpotlightTour
            open={tour.open}
            step={tour.currentStep}
            stepIndex={tour.stepIndex}
            totalSteps={tourSteps.length}
            direction={tour.direction}
            instant={tour.instant}
            targetBox={tour.targetBox}
            viewport={tour.viewport}
            onNext={() => tour.next(false)}
            onPrev={() => tour.prev(false)}
            onGoTo={tour.goTo}
            onSkip={tour.skip}
          />
        ) : null}
      </>
    );
  }

  const visibleOrders = limit ? orders.slice(0, limit) : orders;
  const activeVouchers = orders.filter((order) => order.voucher?.status === "active").length;
  const paidTotal = orders.filter((order) => order.status === "paid").reduce((sum, order) => sum + order.total, 0);

  return (
    <div>
      {!compact ? (
        <dl data-tour="orders-summary" className="mb-8 grid grid-cols-2 overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_8px_24px_rgba(29,53,87,0.05)] sm:grid-cols-3">
          <div className="p-4 sm:p-5">
            <dt className="text-xs text-muted sm:text-sm">Total pesanan</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl">{orders.length.toLocaleString("id-ID")}</dd>
          </div>
          <div className="border-l border-line bg-ice/35 p-4 text-navy dark:bg-white/5 dark:text-ink sm:p-5">
            <dt className="text-xs text-navy/65 dark:text-muted sm:text-sm">Voucher siap ditukar</dt>
            <dd className="mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl">{activeVouchers.toLocaleString("id-ID")}</dd>
          </div>
          <div className="col-span-2 border-t border-line p-4 sm:col-span-1 sm:border-l sm:border-t-0 sm:p-5">
            <dt className="text-xs text-muted sm:text-sm">Belanja lunas</dt>
            <dd className="mt-1.5 break-words text-lg font-semibold tabular-nums sm:text-xl lg:text-2xl">{formatRupiah(paidTotal)}</dd>
          </div>
        </dl>
      ) : null}

      {!compact ? (
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-[-0.02em]">Riwayat transaksi</h2>
            <p className="mt-1 text-sm text-muted">Pilih pesanan untuk melihat resi dan voucher.</p>
          </div>
          <span className="shrink-0 text-xs text-muted tabular-nums">{orders.length.toLocaleString("id-ID")} pesanan</span>
        </div>
      ) : null}

      <ul data-tour={!compact ? "orders-list" : undefined} className="grid gap-3 sm:gap-4">
        {visibleOrders.map((order) => {
          const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
          const label = order.voucher ? VOUCHER_STATUS_LABEL[order.voucher.status] : ORDER_STATUS_LABEL[order.status];
          return (
            <li key={order.code}>
              <Link
                href={`/pesanan/${encodeURIComponent(order.code)}`}
                aria-label={`Lihat pesanan ${order.code} dari ${order.store.name}`}
                className="block rounded-2xl border border-line bg-surface p-4 shadow-[0_8px_24px_rgba(29,53,87,0.05)] transition-[border-color,box-shadow] hover:border-cornflower hover:shadow-[0_12px_28px_rgba(29,53,87,0.09)] sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-canvas text-primary sm:size-12" aria-hidden="true">
                      <ShoppingBag className="size-5" strokeWidth={1.6} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="break-words font-semibold leading-snug">{order.store.name}</h3>
                      <p className="mt-1 break-all text-xs text-muted tabular-nums">{order.code}</p>
                    </div>
                  </div>
                  <span className="inline-flex w-fit shrink-0 rounded-full border border-line bg-canvas px-3 py-1.5 sm:ml-4">
                    <StatusText tone={order.voucher?.status === "active" ? "good" : order.status === "pending" ? "wait" : "muted"}>
                      <span className="text-xs font-medium">{label}</span>
                    </StatusText>
                  </span>
                </div>

                <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                      {formatDateTime(order.created_at)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Package className="size-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                      {itemCount.toLocaleString("id-ID")} barang
                    </span>
                  </div>
                  <div className="flex items-end justify-between gap-4 sm:justify-end">
                    <div className="sm:text-right">
                      <p className="text-xs text-muted">Total</p>
                      <p className="mt-0.5 text-lg font-semibold tabular-nums">{formatRupiah(order.total)}</p>
                    </div>
                    <ChevronRight className="mb-1 size-5 shrink-0 text-primary" strokeWidth={1.7} aria-hidden="true" />
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {enableTour ? (
        <SpotlightTour
          open={tour.open}
          step={tour.currentStep}
          stepIndex={tour.stepIndex}
          totalSteps={tourSteps.length}
          direction={tour.direction}
          instant={tour.instant}
          targetBox={tour.targetBox}
          viewport={tour.viewport}
          onNext={() => tour.next(false)}
          onPrev={() => tour.prev(false)}
          onGoTo={tour.goTo}
          onSkip={tour.skip}
        />
      ) : null}
    </div>
  );
}
