"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Logo } from "@/components/logo";

export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-6 py-12 text-ink">
      <div className="w-full max-w-sm space-y-6 text-center">
        <Logo wordmark className="justify-center text-xl" />
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">Halaman gagal dimuat</h1>
          <p className="text-sm text-muted">
            Koneksi ke server mungkin terputus. Coba muat ulang; data toko dan keranjang Anda tidak hilang.
          </p>
          {error.digest ? <p className="text-xs text-muted">Kode galat: {error.digest}</p> : null}
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white"
          >
            Coba lagi
          </button>
          <Link
            href="/dashboard"
            className="inline-flex rounded-lg border border-line px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-primary"
          >
            Kembali ke peta
          </Link>
        </div>
      </div>
    </main>
  );
}
