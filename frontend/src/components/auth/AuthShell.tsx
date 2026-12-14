/** Kerangka split-screen halaman Login & Register: latar ilustrasi 2D full-bleed di kiri, form bersih di kanan. */
"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LandingWordmark } from "@/components/landing/LandingHeaderControls";
import { ThemeToggle } from "@/components/theme-toggle";
import { useTheme } from "@/components/theme-provider";
import { AuthBoutiqueScene } from "./AuthBoutiqueScene";
import "./auth-atelier.css";

interface AuthShellProps {
  mode: "login" | "register";
  nextPath?: string | null;
  heading: string;
  subtitle: string;
  children: ReactNode;
}

const STUDIO_COPY = {
  login: {
    captionTitle: "Ruang fitting & koleksi lokalmu menunggu.",
    captionBody:
      "Lanjutkan jelajah butik 3D, pantau voucher pesanan, atau buka dashboard untuk menata etalase tokomu.",
  },
  register: {
    captionTitle: "Satu akun untuk jelajah & buka butik.",
    captionBody:
      "Mulai sebagai pencari toko 3D di sekitarmu—dan kapan saja siap, aktifkan tokomu sendiri dari dashboard.",
  },
} as const;

export function AuthShell({
  mode,
  nextPath,
  heading,
  subtitle,
  children,
}: AuthShellProps) {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const copy = STUDIO_COPY[mode];

  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

  return (
    <main className="grid min-h-[100dvh] bg-canvas text-ink lg:grid-cols-12">
      {/* Panel Kiri (Desktop) & Banner Atas (Mobile): Ilustrasi 2D Full-Bleed Edge-to-Edge */}
      <aside
        aria-label="Ilustrasi 2D ruang fitting atelier Virtualy dan maskot Virty"
        className={`relative flex flex-col justify-between overflow-hidden lg:sticky lg:top-0 lg:col-span-7 lg:h-[100dvh] ${
          dark ? "auth-studio-wall--dark text-[#f4f8fb]" : "auth-studio-wall text-[#1d3557]"
        }`}
      >
        {/* Baris atas mengambang di atas dinding atelier */}
        <div className="relative z-20 flex items-center justify-between gap-3 px-5 pt-5 sm:px-8 sm:pt-6 lg:px-10 lg:pt-8 xl:px-12">
          <Link
            href="/"
            aria-label="Virtualy, kembali ke beranda"
            className="font-brand inline-flex items-center rounded-full border border-white/20 bg-[#101c34]/80 px-4 py-2 text-[1.35rem] font-bold leading-none tracking-[-0.035em] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_22px_-6px_rgba(11,22,48,0.28)] backdrop-blur-md transition-opacity duration-150 hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower sm:text-[1.5rem]"
          >
            <LandingWordmark dotClassName="text-[#8fcdf3]" />
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/"
              className={`auth-pressable inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold backdrop-blur-md ${
                dark
                  ? "border-white/15 bg-[#0e1c36]/70 text-white hover:border-[#8fcdf3]/60 hover:bg-[#0e1c36]/90"
                  : "border-[#1d3557]/12 bg-white/80 text-[#1d3557] shadow-[0_2px_8px_rgba(29,53,87,0.06)] hover:border-[#4169e1]/40 hover:bg-white"
              }`}
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Beranda</span>
            </Link>
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </div>

        {/* Judul editorial singkat di ruang dinding atas (Desktop) */}
        <div className="relative z-20 hidden px-10 pt-5 lg:block xl:px-12">
          <h1 className="max-w-[26ch] font-sans text-[1.6rem] font-bold leading-[1.18] tracking-[-0.03em] text-ink xl:text-[1.9rem]">
            {copy.captionTitle}
          </h1>
          <p className="mt-2 max-w-[48ch] text-[13.5px] leading-[1.55] text-muted xl:text-sm">
            {copy.captionBody}
          </p>
        </div>

        {/* Ilustrasi 2D Full-Bleed edge-to-edge menempel mulus dari dinding ke lantai */}
        <div className="relative z-10 mt-auto w-full">
          <div className="hidden lg:block">
            <AuthBoutiqueScene dark={dark} mode={mode} />
          </div>
          <div className="lg:hidden">
            <AuthBoutiqueScene dark={dark} mode={mode} compact />
          </div>

          {/* Indeks studio halus di lantai paling bawah (Desktop) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-3.5 z-20 hidden items-center justify-center gap-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted/85 lg:flex"
          >
            <span>01 Butik 3D</span>
            <span className="text-primary">·</span>
            <span>02 Fitting AR</span>
            <span className="text-primary">·</span>
            <span>03 Peta Toko</span>
          </div>
        </div>
      </aside>

      {/* Panel Kanan: Permukaan Form Bersih & Fokus */}
      <section
        aria-labelledby="auth-heading"
        className={`relative flex flex-col justify-between border-t border-line px-5 pb-8 pt-7 sm:px-10 sm:py-10 lg:col-span-5 lg:border-l lg:border-t-0 lg:px-12 lg:py-9 xl:px-14 ${
          dark ? "bg-[#0d1729]" : "bg-white"
        }`}
      >
        {/* Baris kontrol kanan atas (Desktop) */}
        <div className="hidden items-center justify-between gap-4 lg:flex">
          <Link
            href="/simulation"
            className="text-xs font-semibold text-muted transition-colors duration-150 hover:text-primary"
          >
            Coba simulasi 3D ↗
          </Link>
          <ThemeToggle />
        </div>

        {/* Kartu Form Utama */}
        <div className="mx-auto my-auto w-full max-w-[410px] py-2 lg:py-6">
          {/* Switcher tab Masuk / Daftar yang menjaga parameter ?next */}
          <nav
            aria-label="Pilih masuk atau daftar"
            className={`mb-7 grid grid-cols-2 rounded-full border p-1 ${
              dark
                ? "border-white/15 bg-[#122038]"
                : "border-[#1d3557]/12 bg-[#f4f8fb]"
            }`}
          >
            <Link
              href={`/login${nextQuery}`}
              aria-current={mode === "login" ? "page" : undefined}
              className={`auth-pressable inline-flex min-h-[40px] items-center justify-center rounded-full px-4 text-sm font-semibold ${
                mode === "login"
                  ? "bg-[#4169e1] text-white shadow-[0_6px_16px_-4px_rgba(65,105,225,0.45)]"
                  : dark
                    ? "text-white/75 hover:text-white"
                    : "text-[#5d6f84] hover:text-[#1d3557]"
              }`}
            >
              Masuk
            </Link>
            <Link
              href={`/register${nextQuery}`}
              aria-current={mode === "register" ? "page" : undefined}
              className={`auth-pressable inline-flex min-h-[40px] items-center justify-center rounded-full px-4 text-sm font-semibold ${
                mode === "register"
                  ? "bg-[#4169e1] text-white shadow-[0_6px_16px_-4px_rgba(65,105,225,0.45)]"
                  : dark
                    ? "text-white/75 hover:text-white"
                    : "text-[#5d6f84] hover:text-[#1d3557]"
              }`}
            >
              Daftar
            </Link>
          </nav>

          <h2
            id="auth-heading"
            className="font-display text-[1.75rem] font-bold leading-[1.14] tracking-[-0.03em] text-ink sm:text-[2rem]"
          >
            {heading}
          </h2>
          <p className="mt-2.5 text-sm leading-6 text-muted">{subtitle}</p>

          <div className="mt-7">{children}</div>
        </div>

        {/* Footer tautan bantu */}
        <div className="mx-auto mt-6 flex w-full max-w-[410px] flex-wrap items-center justify-between gap-3 border-t border-line pt-5 text-xs text-muted">
          <Link
            href="/"
            className="font-medium underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
          >
            Kembali ke beranda
          </Link>
          <Link
            href="/simulation"
            className="font-semibold text-primary underline-offset-4 transition-colors duration-150 hover:underline"
          >
            Jelajahi simulasi 3D ↗
          </Link>
        </div>
      </section>
    </main>
  );
}
