/** Lapisan teks sambutan, tombol CTA taktil, dan kontrol suasana 3D di Hero Boutique. */
import Link from "next/link";
import { MoonStar, Sun } from "lucide-react";
import type { ThemeMode } from "./boutique-scene";
import { WordReveal } from "./WordReveal";

export default function HeroEditorialOverlay({
  mode,
  onToggleMode,
}: {
  mode: ThemeMode;
  onToggleMode: () => void;
}) {
  const dark = mode === "dark";

  return (
    <div className="pointer-events-none relative z-20 mx-auto flex h-full w-full max-w-[1440px] flex-col justify-between px-6 pb-8 pt-[92px] sm:px-12 lg:px-24 lg:pb-10 lg:pt-[118px]">
      <div className="my-auto max-w-[540px]">
        <p className="hero-enter-pill inline-flex w-fit items-center gap-2 rounded-full border border-white/55 bg-[#cfeff2]/95 px-4 py-1.5 text-[11px] font-semibold tracking-[0.01em] text-[#1d3557] shadow-sm backdrop-blur-sm">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-[#4169e1] shadow-[0_0_0_3px_rgba(65,105,225,0.22)]"
          />
          Ruang baru untuk fesyen lokal
        </p>

        <h1
          id="hero-heading"
          className="mt-4 text-[2.25rem] font-bold leading-[1.15] tracking-[-0.025em] text-white sm:mt-5 sm:text-[3.15rem] lg:text-[3.4rem]"
          style={{ textShadow: "0 2px 12px rgba(13, 24, 41, 0.56)" }}
        >
          <WordReveal lines={["Brand lokal,", "lebih dekat."]} immediate staggerMs={75} />
        </h1>

        <p
          className="hero-enter-body mt-4 max-w-[460px] text-[14px] leading-[1.65] text-white/95 sm:mt-5 sm:text-[15px]"
          style={{ textShadow: "0 2px 8px rgba(13, 24, 41, 0.52)" }}
        >
          Jelajahi toko virtual 3D dan koleksi UMKM fashion sebelum berkunjung.
        </p>

        <div className="hero-enter-actions pointer-events-auto mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center sm:gap-3.5">
          <a
            href="#teleport-toko"
            className="vy-btn hero-cta-sheen inline-flex h-[50px] w-full items-center justify-center rounded-[12px] bg-[#4169e1] px-6 text-[13.5px] font-semibold text-white shadow-[0_12px_28px_rgba(29,53,87,0.34)] hover:bg-[#3558c7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-[54px] sm:w-auto sm:min-w-[216px] sm:text-[14px]"
          >
            Jelajahi toko virtual
          </a>

          <Link
            href="/login"
            className="vy-btn vy-link-arrow hidden h-[54px] items-center justify-center rounded-[12px] border border-[#d7e6ec] bg-white px-5 text-[14px] font-semibold text-[#1d3557] shadow-[0_8px_20px_rgba(13,24,41,0.18)] hover:border-[#8fcdf3] hover:bg-[#f8fcfd] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex sm:min-w-[186px]"
          >
            Saya pemilik toko
          </Link>

          <Link
            href="/login"
            className="vy-link-arrow inline-flex min-h-[44px] items-center justify-center gap-1.5 text-[13px] font-semibold text-white hover:underline sm:hidden"
            style={{ textShadow: "0 2px 8px rgba(13, 24, 41, 0.55)" }}
          >
            Saya pemilik toko <span className="vy-arrow" aria-hidden="true">↗</span>
          </Link>
        </div>

        <p
          className="hero-enter-cue mt-4 hidden text-[12px] font-medium text-white/90 sm:block"
          style={{ textShadow: "0 2px 6px rgba(13, 24, 41, 0.52)" }}
        >
          Pilih lebih dulu, lalu datang dengan gaya yang pas.
        </p>
      </div>

      <div className="hero-enter-cue pointer-events-auto flex flex-wrap items-center justify-between gap-3">
        <a
          href="#journey"
          className="vy-btn inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#0d1829]/30 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/95 backdrop-blur-sm hover:bg-[#0d1829]/45 hover:text-white"
        >
          <span>Scroll untuk melanjutkan</span>
          <span aria-hidden="true">↓</span>
        </a>

        <button
          type="button"
          onClick={onToggleMode}
          aria-pressed={dark}
          className="vy-btn hidden min-h-[40px] items-center gap-2 rounded-full border border-white/30 bg-[#0d1829]/40 px-4 text-[11.5px] font-medium text-white backdrop-blur-md hover:border-white/55 hover:bg-[#0d1829]/55 sm:inline-flex"
        >
          {dark ? (
            <Sun className="size-3.5 text-[#8fcdf3]" aria-hidden="true" />
          ) : (
            <MoonStar className="size-3.5 text-[#cfeff2]" aria-hidden="true" />
          )}
          <span>{dark ? "Suasana malam aktif · Ubah ke pagi" : "Geser kursor di ruang 3D · Coba suasana malam"}</span>
        </button>
      </div>
    </div>
  );
}
