"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Minus,
  Receipt,
  Ticket,
  TrendingDown,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { loadSalesReport, type AnalyticsRange, type DailySales, type SalesReport } from "@/dashboard/analytics";
import { storeSlug, type StoreRecord } from "@/dashboard/stores";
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
  up: "text-emerald-700 dark:text-emerald-300",
  down: "text-danger",
  flat: "text-muted",
};

const FEATURED_TONE_CLASS: Record<Tone, string> = {
  up: "text-emerald-200",
  down: "text-red-200",
  flat: "text-white/70",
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

  const updateHover = (clientX: number, element: HTMLDivElement) => {
    const rect = element.getBoundingClientRect();
    const index = Math.floor(((clientX - rect.left) / rect.width) * count);
    setHover(Math.min(count - 1, Math.max(0, index)));
  };

  return (
    <div className="rounded-2xl bg-canvas-soft p-3 dark:bg-canvas sm:p-4">
      <div className="relative flex gap-2 sm:gap-3">
        <div className="flex h-48 w-12 shrink-0 flex-col justify-between text-right text-[11px] text-muted tabular-nums sm:w-14">
          {ticks.map((tick) => (
            <span key={tick}>{tick === 0 ? "0" : compact.format(tick)}</span>
          ))}
        </div>
        <div
          className="relative h-48 min-w-0 flex-1 touch-pan-y"
          onPointerLeave={() => setHover(null)}
          onPointerDown={(event) => updateHover(event.clientX, event.currentTarget)}
          onPointerMove={(event) => updateHover(event.clientX, event.currentTarget)}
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
                  className={hover === index ? "fill-primary dark:fill-sky" : "fill-cornflower/70 dark:fill-cornflower"}
                />
              );
            })}
          </svg>
          {active && hover !== null ? (
            <div
              className="pointer-events-none absolute top-0 z-10 w-max -translate-x-1/2 rounded-xl border border-navy bg-navy px-3 py-2 text-xs text-white shadow-lg dark:border-ice dark:bg-ice dark:text-navy"
              style={{ left: `${Math.min(88, Math.max(12, ((hover + 0.5) / count) * 100))}%` }}
            >
              <p className="text-white/65 dark:text-navy/65">{dayLabel(active.date, true)}</p>
              <p className="mt-0.5 font-semibold tabular-nums">{formatRupiah(active.revenue)}</p>
              <p className="text-white/65 tabular-nums dark:text-navy/65">{active.orders} pesanan lunas</p>
            </div>
          ) : null}
        </div>
      </div>
      <div className="ml-14 mt-2 flex justify-between text-[11px] text-muted sm:ml-[68px]">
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

function DeltaIcon({ tone }: { tone: Tone }) {
  const Icon = tone === "up" ? TrendingUp : tone === "down" ? TrendingDown : Minus;
  return <Icon className="size-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />;
}

function Stat({
  label,
  value,
  delta,
  icon,
}: {
  label: string;
  value: string;
  delta: { text: string; tone: Tone };
  icon: ReactNode;
}) {
  return (
    <div className="relative min-w-0 py-4 pl-16 pr-4 md:py-5 md:pl-[76px] md:pr-5">
      <span
        className="absolute left-4 top-4 grid size-9 place-items-center rounded-xl bg-white/70 text-primary shadow-sm ring-1 ring-navy/5 dark:bg-white/10 dark:text-sky dark:ring-white/10 md:left-5 md:top-5"
        aria-hidden="true"
      >
        {icon}
      </span>
      <dt className="text-xs font-medium text-navy/65 dark:text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere] tabular-nums">
        {value}
      </dd>
      <dd className={`mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed ${TONE_CLASS[delta.tone]}`}>
        <span className="mt-0.5 shrink-0">
          <DeltaIcon tone={delta.tone} />
        </span>
        <span>{delta.text}</span>
      </dd>
    </div>
  );
}

/**
 * Kondisi toko belum beromzet: tampil ringkas dengan penjelasan dan langkah
 * lanjut, bukan grafik kosong setinggi 300 px yang terlihat seperti ruang
 * kosong di dasar halaman.
 */
function EmptySales({
  store,
  range,
  current,
}: {
  store: Pick<StoreRecord, "name">;
  range: AnalyticsRange;
  current: SalesReport["current"];
}) {
  const slug = storeSlug(store.name);
  const rows = [
    { label: "Omzet", value: formatRupiah(current.revenue) },
    { label: "Pesanan lunas", value: current.paid_orders.toLocaleString("id-ID") },
    { label: "Voucher ditukar", value: current.vouchers_redeemed.toLocaleString("id-ID") },
  ];

  return (
    <div className="overflow-hidden rounded-[24px] border border-line bg-surface shadow-[0_12px_30px_rgba(29,53,87,0.05)] sm:rounded-[28px]">
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,248px)]">
        <div className="relative isolate overflow-hidden bg-ice/70 p-5 dark:bg-canvas sm:p-6 md:p-7">
          <BarChart3
            className="pointer-events-none absolute -bottom-10 -right-6 -z-10 size-36 -rotate-6 text-primary/10 sm:size-40"
            strokeWidth={1.2}
            aria-hidden="true"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface/85 px-2.5 py-1 text-[11px] font-semibold text-primary ring-1 ring-primary/15 dark:bg-white/10 dark:text-sky dark:ring-white/10">
            <CalendarRange className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
            Periode {range} hari
          </span>
          <h3 className="mt-3.5 text-lg font-semibold tracking-[-0.02em] sm:text-xl">Belum ada omzet di periode ini</h3>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Grafik harian dan produk terlaris otomatis terisi begitu ada pesanan lunas dari kasir toko 3D.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href={`/simulation/${slug}`}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Buka toko 3D
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-line bg-surface px-4 text-sm font-medium text-ink transition-colors hover:border-cornflower hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              Bagikan dari peta
            </Link>
          </div>
        </div>

        <dl className="divide-y divide-line bg-surface px-5 py-4 sm:px-6">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3 py-2.5">
              <dt className="text-xs text-muted">{row.label}</dt>
              <dd className="text-sm font-semibold tabular-nums">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

/**
 * Analitik penjualan untuk toko-toko milik pengguna (sudah difilter pemanggil).
 * Tidak merender apa pun bila daftar kosong.
 */
export function SalesAnalytics({ stores }: { stores: readonly StoreRecord[] }) {
  const [storeId, setStoreId] = useState<string | null>(stores[0]?.id ?? null);
  const [range, setRange] = useState<AnalyticsRange>(30);
  const [report, setReport] = useState<SalesReport | null>(null);
  const [reportKey, setReportKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setStoreId((current) => (current && stores.some((store) => store.id === current) ? current : stores[0]?.id ?? null));
  }, [stores]);

  useEffect(() => {
    if (!storeId) return;
    const key = `${storeId}:${range}`;
    let active = true;
    setLoading(true);
    setError(null);
    loadSalesReport(storeId, range)
      .then((next) => {
        if (!active) return;
        setReport(next);
        setReportKey(key);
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

  const store = useMemo(() => stores.find((item) => item.id === storeId) ?? null, [stores, storeId]);
  // Angka hanya ditampilkan bila berasal dari toko dan rentang yang sedang aktif,
  // supaya data lama tidak sempat tampil di bawah pilihan baru.
  const activeReport = storeId && reportKey === `${storeId}:${range}` ? report : null;

  if (!store) return null;

  return (
    <SalesAnalyticsView
      stores={stores}
      store={store}
      range={range}
      report={activeReport}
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
  const revenueChange = change(current?.revenue ?? 0, previous?.revenue ?? 0, range, "percent");
  const noSales = report !== null && report.current.paid_orders === 0;

  return (
    <section className="space-y-5 sm:space-y-6" aria-labelledby="sales-analytics-title" aria-busy={loading}>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-[0_8px_20px_rgba(65,105,225,0.2)]" aria-hidden="true">
            <BarChart3 className="size-5" strokeWidth={1.7} />
          </span>
          <div className="min-w-0">
            <h2 id="sales-analytics-title" className="text-xl font-semibold tracking-[-0.025em] sm:text-2xl">
              Penjualan
            </h2>
            {stores.length > 1 ? (
              <select
                className="mt-1.5 min-h-9 w-full max-w-64 rounded-xl border border-line bg-surface px-2.5 text-sm text-ink"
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
              <p className="mt-0.5 truncate text-sm font-medium text-muted">{store.name}</p>
            )}
            <p className="mt-1 text-[11px] text-muted sm:text-xs">
              {report ? `${dayLabel(report.from)} - ${dayLabel(report.to, true)}` : "Memuat ringkasan periode"}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 rounded-xl border border-line bg-surface p-1 shadow-sm sm:w-auto" role="group" aria-label="Rentang waktu">
          {RANGES.map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={range === days}
              onClick={() => onRangeChange(days)}
              className={`min-h-9 rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary sm:px-4 sm:text-sm ${
                range === days ? "bg-primary text-white shadow-sm" : "text-muted hover:bg-canvas-soft hover:text-ink"
              }`}
            >
              {days} hari
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="rounded-2xl border border-danger bg-surface px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {current && previous && report && !noSales ? (
        <>
          <dl className="grid overflow-hidden rounded-[28px] bg-primary text-white shadow-[0_20px_50px_rgba(65,105,225,0.16)] md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div className="relative isolate overflow-hidden p-5 sm:p-7 md:p-8">
              <BarChart3
                className="pointer-events-none absolute -bottom-10 -right-8 -z-10 size-48 rotate-[-8deg] text-white/[0.07] sm:size-56"
                strokeWidth={1.2}
                aria-hidden="true"
              />
              <dt className="relative flex items-center gap-2 text-sm font-medium text-white/80">
                <Wallet className="size-4" strokeWidth={1.7} aria-hidden="true" />
                Omzet
              </dt>
              <dd className="relative mt-5 text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-none tracking-[-0.045em] [overflow-wrap:anywhere] tabular-nums">
                {formatRupiah(current.revenue)}
              </dd>
              <dd className="relative mt-5">
                <span
                  className={`inline-flex max-w-full items-start gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs leading-relaxed ${FEATURED_TONE_CLASS[revenueChange.tone]}`}
                >
                  <span className="mt-0.5 shrink-0">
                    <DeltaIcon tone={revenueChange.tone} />
                  </span>
                  <span>{revenueChange.text}</span>
                </span>
              </dd>
              <dd className="relative mt-5 max-w-sm text-xs leading-relaxed text-white/65 sm:text-sm">
                Total omzet dari pesanan lunas dalam periode ini.
              </dd>
            </div>
            <div className="grid divide-y divide-navy/10 bg-ice text-navy sm:grid-cols-3 sm:divide-x sm:divide-y-0 md:grid-cols-1 md:divide-x-0 md:divide-y dark:divide-white/10 dark:bg-canvas dark:text-ink">
              <Stat
                label="Pesanan lunas"
                value={current.paid_orders.toLocaleString("id-ID")}
                delta={change(current.paid_orders, previous.paid_orders, range, "count")}
                icon={<CheckCircle2 className="size-4" strokeWidth={1.7} />}
              />
              <Stat
                label="Rata-rata per pesanan"
                value={formatRupiah(current.average_order)}
                delta={change(current.average_order, previous.average_order, range, "percent")}
                icon={<Receipt className="size-4" strokeWidth={1.7} />}
              />
              <Stat
                label="Voucher ditukar"
                value={current.vouchers_redeemed.toLocaleString("id-ID")}
                delta={change(current.vouchers_redeemed, previous.vouchers_redeemed, range, "count")}
                icon={<Ticket className="size-4" strokeWidth={1.7} />}
              />
            </div>
          </dl>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 rounded-[24px] border border-line bg-surface p-4 shadow-[0_12px_30px_rgba(29,53,87,0.05)] sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ice text-primary dark:bg-primary/20 dark:text-sky" aria-hidden="true">
                    <BarChart3 className="size-4" strokeWidth={1.7} />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold">Omzet harian</h3>
                    <p className="mt-0.5 text-xs text-muted">Arahkan atau sentuh grafik untuk rincian.</p>
                  </div>
                </div>
                <div className="text-xs leading-relaxed text-muted sm:text-right">
                  <p className="font-medium text-ink tabular-nums">{current.items_sold.toLocaleString("id-ID")} barang terjual</p>
                  {current.pending_orders > 0 ? <p>{current.pending_orders} menunggu pembayaran</p> : null}
                </div>
              </div>
              <div className="mt-5">
                <RevenueChart daily={report.daily} />
              </div>
            </div>

            <div className="min-w-0 rounded-[24px] border border-line bg-ice/60 p-4 dark:bg-canvas sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-white" aria-hidden="true">
                  <Trophy className="size-4" strokeWidth={1.7} />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Produk terlaris</h3>
                  <p className="mt-0.5 text-xs text-muted">Berdasarkan kontribusi omzet.</p>
                </div>
              </div>
              {report.top_products.length === 0 ? (
                <p className="mt-5 rounded-xl bg-surface px-3.5 py-4 text-sm leading-relaxed text-muted">
                  Belum ada produk terjual di rentang ini.
                </p>
              ) : (
                <ol className="mt-5 space-y-4">
                  {report.top_products.map((item, index) => (
                    <li key={item.product_id || item.name} className="border-b border-navy/10 pb-4 last:border-0 last:pb-0 dark:border-white/10">
                      <div className="flex items-start gap-3">
                        <span
                          className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-semibold tabular-nums ${
                            index === 0 ? "bg-primary text-white" : "bg-surface text-muted ring-1 ring-line"
                          }`}
                          aria-label={`Peringkat ${index + 1}`}
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <p className="min-w-0 break-words text-sm font-medium leading-snug">{item.name}</p>
                            <p className="shrink-0 text-xs font-semibold tabular-nums">{formatRupiah(item.revenue)}</p>
                          </div>
                          <p className="mt-1 text-[11px] text-muted tabular-nums">
                            {item.quantity} pcs terjual · {categoryLabel(item.category)}
                          </p>
                          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/80 dark:bg-white/10">
                            <div
                              className={index === 0 ? "h-full rounded-full bg-primary" : "h-full rounded-full bg-cornflower"}
                              style={{ width: `${Math.max(4, (item.revenue / topMax) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </>
      ) : current && previous && report ? (
        <EmptySales store={store} range={range} current={current} />
      ) : !error ? (
        <div className="grid h-64 animate-pulse place-items-center rounded-[28px] border border-primary/20 bg-ice/40 motion-reduce:animate-none dark:bg-surface" role="status">
          <span className="text-sm font-medium text-muted">Menyiapkan ringkasan penjualan…</span>
        </div>
      ) : null}
    </section>
  );
}
