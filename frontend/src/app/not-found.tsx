import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";

export const metadata: Metadata = {
  title: "Halaman tidak ditemukan",
};

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-6 py-12 text-ink">
      <div className="w-full max-w-sm space-y-6 text-center">
        <Logo wordmark className="justify-center text-xl" />
        <div className="space-y-2">
          <p className="font-display text-5xl font-semibold tracking-[-0.03em] text-primary">404</p>
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">Halaman ini tidak ada</h1>
          <p className="text-sm text-muted">
            Tautannya mungkin salah ketik, atau tokonya sudah tidak aktif. Cari toko lain lewat peta.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/dashboard" className="inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white">
            Buka peta toko
          </Link>
          <Link
            href="/"
            className="inline-flex rounded-lg border border-line px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-primary"
          >
            Ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
