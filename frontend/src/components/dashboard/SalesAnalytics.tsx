"use client";

import { useEffect, useMemo, useState } from "react";
import { loadSalesReport, type AnalyticsRange, type DailySales, type SalesReport } from "@/dashboard/analytics";
import { isStoreApiEnabled, loadStores, type StoreRecord } from "@/dashboard/stores";
import { GARMENT_CATEGORIES, formatRupiah } from "@/store3d/catalog";

const RANGES: readonly AnalyticsRange[] = [7, 30, 90];

const compact = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 1 });

function categoryLabel(unit: number): string {
  return GARMENT_CATEGORIES.find((category) => category.unit === unit)?.label ?? "Produk";
}

function dayLabel(date: string, withYear = false): string {
  const parsed = new Date(`${date}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: withYear ? "numeric" : undefined,
    timeZone: "Asia/Jakarta",
  });
}

type Tone = "up" | "down" | "flat";

/** Perubahan dibanding periode sebelumnya: persen untuk rupiah, selisih untuk hitungan. */
function change(current: number, previous: number, days: number, mode: "percent" | "count"): { text: string; tone: Tone } {
  const suffix = `vs ${days} hari sebelumnya`;
  if (current === previous) return { text: `Sama ${suffix}`, tone: "flat" };
  const tone: Tone = current > previous ? "up" : "down";
  if (mode === "count") {
    const diff = current - previous;
    return { text: `${diff > 0 ? "+" : ""}${diff.toLocaleString("id-ID")} ${suffix}`, tone };
  }
  if (previous === 0) return { text: `Naik dari nol ${suffix}`, tone };
  const percent = Math.round(((current - previous) / previous) * 100);
  return { text: `${percent > 0 ? "+" : ""}${percent}% ${suffix}`, tone };
}

const TONE_CLASS: Record<Tone, string> = {
  up: "text-emerald-700 dark:text-emerald-400",
  down: "text-danger",
  flat: "text-muted",
};

/** Batas atas sumbu yang "bulat" (1, 2, 2,5, 5 × 10^n) agar garis bantu mudah dibaca. */
function niceMax(value: number): number {
  if (value <= 0) return 100000;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (value <= step * base) return step * base;
  }
  return 10 * base;
}

function RevenueChart({ daily }: { daily: DailySales[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...daily.map((point) => point.revenue)));
  const ticks = [max, max / 2, 0];
  const count = Math.max(daily.length, 1);
  const gap = count > 40 ? 0.15 : 0.3;
  const active = hover !== null ? daily[hover] : null;
  const labelIndexes = count <= 1 ? [0] : [0, Math.floor((count - 1) / 2), count - 1];

  return (
    <div>
      <div className="relative flex gap-3">
        <div className="flex h-48 w-14 shrink-0 flex-col justify-between text-right font-mono text-[11px] text-muted tabular-nums">
          {ticks.map((tick) => (
            <span key={tick}>{tick === 0 ? "0" : compact.format(tick)}</span>
          ))}
        </div>
        <div
          className="relative h-48 min-w-0 flex-1"
          onMouseLeave={() => setHover(null)}
          onMouseMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const index = Math.floor(((event.clientX - rect.left) / rect.width) * count);
            setHover(Math.min(count - 1, Math.max(0, index)));
          }}
          aria-hidden="true"
        >
          <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${count} 100`} preserveAspectRatio="none">
            {[0, 50, 100].map((y) => (
              <line
                key={y}
                x1={0}
                x2={count}
                y1={y}
                y2={y}
                className="stroke-line"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {daily.map((point, index) => {
              const height = (point.revenue / max) * 100;
              return (
                <rect
                  key={point.date}
                  x={index + gap / 2}
                  width={1 - gap}
                  y={100 - height}
                  height={height}
                  className={hover === index ? "fill-primary" : "fill-primary/55"}
                />
              );
            })}
          </svg>
          {active && hover !== null ? (
            <div
              className="pointer-events-none absolute top-0 z-10 w-max -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-sm"
              style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / count) * 100))}%` }}
            >
              <p className="text-muted">{dayLabel(active.date, true)}</p>
              <p className="mt-0.5 font-medium tabular-nums">{formatRupiah(active.revenue)}</p>
              <p className="text-muted tabular-nums">{active.orders} pesanan lunas</p>
            </div>
          ) : null}
        </div>
      </div>
      <div className="ml-[68px] mt-2 flex justify-between font-mono text-[11px] text-muted">
        {labelIndexes.map((index) => (
          <span key={index}>{daily[index] ? dayLabel(daily[index].date) : ""}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Omzet harian</caption>
        <thead>
          <tr>
            <th>Tanggal</th>
            <th>Omzet</th>
            <th>Pesanan lunas</th>
          </tr>
        </thead>
        <tbody>
          {daily.map((point) => (
            <tr key={point.date}>
              <td>{dayLabel(point.date, true)}</td>
              <td>{formatRupiah(point.revenue)}</td>
              <td>{point.orders}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value, delta }: { label: string; value: string; delta: { text: string; tone: Tone } }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 text-xl font-semibold tabular-nums">{value}</dd>
      <dd className={`mt-1 text-xs tabular-nums ${TONE_CLASS[delta.tone]}`}>{delta.text}</dd>
    </div>
  );
}

/**
 * Analitik penjualan toko milik pengguna. Tidak merender apa pun bila pengguna
 * belum punya toko atau API toko belum aktif.
 */
export function SalesAnalytics({ userId }: { userId: string }) {
  const apiEnabled = isStoreApiEnabled();
  const [stores, setStores] = useState<StoreRecord[] | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [range, setRange] = useState<AnalyticsRange>(30);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!apiEnabled) return;
    let active = true;
    loadStores()
      .then((all) => {
        if (!active) return;
        const owned = all.filter((store) => store.owner_id === userId);
        setStores(owned);
        setStoreId((current) => current ?? owned[0]?.id ?? null);
      })
      .catch(() => {
        if (active) setStores([]);
      });
    return () => {
      active = false;
    };
  }, [apiEnabled, userId]);

  useEffect(() => {
    if (!storeId) return;
    let active = true;
    setLoading(true);
    setError(null);
    loadSalesReport(storeId, range)
      .then((next) => {
        if (active) setReport(next);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [storeId, range]);

  const store = useMemo(() => stores?.find((item) => item.id === storeId) ?? null, [stores, storeId]);

  if (!apiEnabled || !stores || stores.length === 0 || !store) return null;

  return (
    <SalesAnalyticsView
      stores={stores}
      store={store}
      range={range}
      report={report}
      error={error}
      loading={loading}
      onRangeChange={setRange}
      onStoreChange={setStoreId}
    />
  );
}

interface SalesAnalyticsViewProps {
  stores: readonly Pick<StoreRecord, "id" | "name">[];
  store: Pick<StoreRecord, "id" | "name">;
  range: AnalyticsRange;
  report: SalesReport | null;
  error: string | null;
  loading: boolean;
  onRangeChange: (range: AnalyticsRange) => void;
  onStoreChange: (storeId: string) => void;
}

/** Tampilan analitik tanpa pengambilan data (dipakai SalesAnalytics). */
export function SalesAnalyticsView({
  stores,
  store,
  range,
  report,
  error,
  loading,
  onRangeChange,
  onStoreChange,
}: SalesAnalyticsViewProps) {
  const topMax = Math.max(1, ...(report?.top_products.map((item) => item.revenue) ?? [1]));
  const current = report?.current;
  const previous = report?.previous;
  const noSales = report !== null && report.current.paid_orders === 0;

  return (
    <section className="space-y-4" aria-labelledby="sales-analytics-title" aria-busy={loading}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id="sales-analytics-title" className="text-lg font-semibold">
            Penjualan
          </h2>
          {stores.length > 1 ? (
            <select
              className="mt-1 rounded-lg border border-line bg-surface px-2 py-1 text-sm"
              value={store.id}
              onChange={(event) => onStoreChange(event.target.value)}
              aria-label="Pilih toko"
            >
              {stores.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="truncate text-sm text-muted">
              {store.name}
              {report ? ` · ${dayLabel(report.from)} – ${dayLabel(report.to, true)}` : ""}
            </p>
          )}
        </div>
        <div className="flex rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="Rentang waktu">
          {RANGES.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={range === days}
              onClick={() => onRangeChange(days)}
              className={`min-h-8 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary ${
                range === days ? "bg-canvas-soft font-medium text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {days} hari
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {current && previous && report ? (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Omzet" value={formatRupiah(current.revenue)} delta={change(current.revenue, previous.revenue, range, "percent")} />
            <Stat
              label="Pesanan lunas"
              value={current.paid_orders.toLocaleString("id-ID")}
              delta={change(current.paid_orders, previous.paid_orders, range, "count")}
            />
            <Stat
              label="Rata-rata per pesanan"
              value={formatRupiah(current.average_order)}
              delta={change(current.average_order, previous.average_order, range, "percent")}
            />
            <Stat
              label="Voucher ditukar"
              value={current.vouchers_redeemed.toLocaleString("id-ID")}
              delta={change(current.vouchers_redeemed, previous.vouchers_redeemed, range, "count")}
            />
          </dl>

          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="rounded-xl border border-line bg-surface p-5">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium">Omzet harian</h3>
                <p className="text-xs text-muted tabular-nums">
                  {current.items_sold.toLocaleString("id-ID")} barang terjual
                  {current.pending_orders > 0 ? ` · ${current.pending_orders} menunggu pembayaran` : ""}
                </p>
              </div>
              <RevenueChart daily={report.daily} />
              {noSales ? (
                <p className="mt-4 text-sm text-muted">
                  Belum ada pesanan lunas di rentang ini. Angka muncul setelah pembeli membayar di kasir toko 3D.
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-line bg-surface p-5">
              <h3 className="text-sm font-medium">Produk terlaris</h3>
              {report.top_products.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Belum ada produk terjual di rentang ini.</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {report.top_products.map((item, index) => (
                    <li key={item.product_id || item.name}>
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate">
                          <span className="mr-2 font-mono text-xs text-muted">{index + 1}</span>
                          {item.name}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatRupiah(item.revenue)}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-canvas-soft">
                          <div
                            className={index === 0 ? "h-full rounded-full bg-primary" : "h-full rounded-full bg-muted/40"}
                            style={{ width: `${Math.max(4, (item.revenue / topMax) * 100)}%` }}
                          />
                        </div>
                        <span className="shrink-0 text-xs text-muted tabular-nums">
                          {item.quantity} pcs · {categoryLabel(item.category)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </>
      ) : !error ? (
        <div className="h-64 animate-pulse rounded-xl border border-line bg-surface motion-reduce:animate-none" />
      ) : null}
    </section>
  );
}
