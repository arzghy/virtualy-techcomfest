import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { LandingWordmark } from "@/components/landing/LandingHeaderControls";
import { ThemeToggle } from "@/components/theme-toggle";
import { TourTriggerButton } from "@/components/tour/TourTriggerButton";
import { VirtyPageWidget } from "@/components/virty/VirtyPageWidget";

/** Kerangka halaman pembayaran dengan navbar dan panel judul seperti profil. */
export function PaymentShell({
  title,
  description,
  backHref = "/dashboard",
  backLabel = "Kembali ke peta",
  virtyView,
  tourKey,
  children,
}: {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  /** Bila diisi, widget Virty tampil dengan konteks layar halaman ini. */
  virtyView?: "orders" | "voucher";
  tourKey?: string;
  children: ReactNode;
}) {
  const shortBackLabel = backHref === "/dashboard" ? "Peta" : backHref === "/profile" ? "Profil" : "Pesanan";

  return (
    <main className="min-h-dvh bg-canvas-soft text-ink print:bg-white">
      <header className="fixed inset-x-0 top-5 z-50 px-4 sm:px-6 print:hidden">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3 rounded-full border border-white/25 bg-[#10131a]/80 px-4 py-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-xl backdrop-saturate-150">
            <Link
              href="/"
              aria-label="Virtualy, kembali ke landing page"
              className="pl-1.5 font-brand text-[22px] font-bold leading-none tracking-[-0.035em] text-white transition-opacity duration-150 hover:opacity-90"
            >
              <LandingWordmark dotClassName="text-[#8fcdf3]" />
            </Link>
            <div className="flex items-center gap-2">
              {tourKey ? <TourTriggerButton tourKey={tourKey} label="Panduan halaman ini" /> : null}
              <ThemeToggle className="!size-9 !rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition-colors hover:border-white/45 hover:bg-white/25 sm:!size-10" />
              <Link
                href={backHref}
                className="vy-btn inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[#4169e1] px-3 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#3558c7] active:scale-[0.97] sm:h-10 sm:px-5"
              >
                <ArrowLeft className="size-4" strokeWidth={1.7} aria-hidden="true" />
                <span className="hidden sm:inline">{backLabel}</span>
                <span className="sm:hidden">{shortBackLabel}</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 pb-20 pt-24 sm:px-6 sm:pb-24 sm:pt-28 lg:px-8 print:p-0">
        <section className="relative mb-8 overflow-hidden rounded-2xl bg-primary p-5 text-white shadow-[0_16px_40px_rgba(65,105,225,0.18)] sm:mb-10 sm:p-6 lg:p-8 print:mb-6 print:rounded-none print:bg-white print:p-0 print:text-ink print:shadow-none">
          <ReceiptText
            className="pointer-events-none absolute -bottom-10 -right-6 size-44 -rotate-6 text-white/[0.08] sm:size-52 print:hidden"
            strokeWidth={1}
            aria-hidden="true"
          />
          <div className="relative flex items-center gap-4 sm:gap-5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/20 bg-white/15 sm:size-14 print:hidden" aria-hidden="true">
              <ReceiptText className="size-6 sm:size-7" strokeWidth={1.5} />
            </span>
            <div className="min-w-0">
              <h1 className="text-balance text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-3xl">{title}</h1>
              {description ? <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/75 print:text-muted">{description}</p> : null}
            </div>
          </div>
        </section>
        {children}
      </div>
      {virtyView ? <VirtyPageWidget view={virtyView} /> : null}
    </main>
  );
}

/** Tombol sekunder yang sama dengan halaman profil. */
export const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-center text-sm font-medium transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50";

/** Tombol utama: satu per layar. */
export const primaryActionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-center text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50";

export type StatusTone = "good" | "wait" | "muted";

/** Status pesanan/voucher sebagai teks dengan titik warna, bukan badge penuh. */
export function StatusText({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  const dot = tone === "good" ? "bg-emerald-500" : tone === "wait" ? "bg-primary" : "bg-muted";
  return (
    <span className={`inline-flex items-center gap-2 text-sm ${tone === "muted" ? "text-muted" : "text-ink"}`}>
      <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}

export function Notice({ tone = "muted", children }: { tone?: "muted" | "danger" | "success"; children: ReactNode }) {
  const toneClass =
    tone === "danger"
      ? "border-danger text-danger"
      : tone === "success"
        ? "border-emerald-600 text-emerald-700 dark:text-emerald-400"
        : "border-line text-muted";
  return (
    <p role={tone === "danger" ? "alert" : "status"} className={`rounded-xl border bg-surface px-4 py-3 text-sm ${toneClass}`}>
      {children}
    </p>
  );
}
