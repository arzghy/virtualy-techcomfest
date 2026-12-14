import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { VirtyPageWidget } from "@/components/virty/VirtyPageWidget";

/** Kerangka halaman pesanan & voucher, mengikuti gaya halaman profil. */
export function PaymentShell({
  title,
  backHref = "/dashboard",
  backLabel = "Kembali ke peta",
  virtyView,
  children,
}: {
  title: string;
  backHref?: string;
  backLabel?: string;
  /** Bila diisi, widget Virty tampil dengan konteks layar halaman ini. */
  virtyView?: "orders" | "voucher";
  children: ReactNode;
}) {
  return (
    <main className="min-h-dvh bg-canvas px-5 py-10 text-ink print:bg-white print:py-0">
      <div className="mx-auto w-full max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4 print:hidden">
          <Logo wordmark className="text-xl" />
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-4" strokeWidth={1.6} aria-hidden="true" />
            {backLabel}
          </Link>
        </div>
        <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">{title}</h1>
        {children}
      </div>
      {virtyView ? <VirtyPageWidget view={virtyView} /> : null}
    </main>
  );
}

/** Tombol sekunder yang sama dengan halaman profil. */
export const actionClass =
  "inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm transition-colors hover:border-primary/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50";

/** Tombol utama: satu per layar. */
export const primaryActionClass =
  "inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50";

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
