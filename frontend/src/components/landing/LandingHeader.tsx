/** Header navigasi tetap di bagian atas landing page (desktop + menu laci mobile). */
"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ThemeMode } from "./boutique-scene";
import {
  LANDING_NAV_ITEMS,
  LandingWordmark,
  MotionToggle,
  ThemeToggle,
  type LandingNavId,
} from "./LandingHeaderControls";

export type { LandingNavId };
export { LandingWordmark };

export default function LandingHeader({
  visible,
  mode,
  pastBoutique,
  activeSection,
  motionReduced,
  onToggleMode,
  onToggleMotion,
}: {
  visible: boolean;
  mode: ThemeMode;
  pastBoutique: boolean;
  activeSection: LandingNavId;
  motionReduced: boolean;
  onToggleMode: () => void;
  onToggleMotion: () => void;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const dark = mode === "dark";

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const bar = progressBarRef.current;
      if (!bar) return;
      const scrollable = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <header
      hidden={!visible}
      className={`fixed inset-x-0 top-0 z-40 border-b backdrop-blur-[14px] transition-colors duration-200 ${
        dark
          ? pastBoutique
            ? "border-[#29415e] bg-[#0d1829]/90 text-white shadow-[0_8px_28px_rgba(3,10,22,0.34)]"
            : "border-white/15 bg-[#0d1829]/78 text-white shadow-[0_8px_24px_rgba(3,10,22,0.24)]"
          : pastBoutique
            ? "border-[#d7e6ec] bg-[#f8fcfd]/92 text-[#1d3557] shadow-[0_8px_28px_rgba(29,53,87,0.08)]"
            : "border-white/65 bg-white/82 text-[#1d3557] shadow-[0_8px_24px_rgba(29,53,87,0.08)]"
      }`}
    >
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-6 sm:h-[84px] sm:px-12 lg:px-24">
        <a
          href="#toko"
          aria-label="Virtualy, kembali ke toko virtual"
          className="font-brand text-[23px] font-bold leading-none tracking-[-0.035em] sm:text-[28px]"
        >
          <LandingWordmark dotClassName={dark ? "text-[#8fcdf3]" : "text-[#4169e1]"} />
        </a>

        <nav aria-label="Navigasi utama" className="hidden items-center gap-7 lg:flex">
          {LANDING_NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={item.href}
                aria-current={isActive ? "location" : undefined}
                className={`relative inline-flex h-[44px] items-center text-[13px] transition-colors duration-150 ${
                  isActive
                    ? dark
                      ? "font-semibold text-white"
                      : "font-semibold text-[#1d3557]"
                    : dark
                      ? "font-medium text-white/75 hover:text-white"
                      : "font-medium text-[#1d3557]/80 hover:text-[#1d3557]"
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-1.5 h-[3px] origin-left rounded-[2px] transition-transform duration-200 ${
                    dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"
                  } ${isActive ? "scale-x-100" : "scale-x-0"}`}
                  style={{ transitionTimingFunction: "var(--ease-out)" }}
                />
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden sm:block">
            <MotionToggle motionReduced={motionReduced} onToggle={onToggleMotion} dark={dark} />
          </div>
          <ThemeToggle mode={mode} onToggle={onToggleMode} />
          <Link
            href="/login"
            className={`vy-btn inline-flex h-10 items-center justify-center rounded-full border px-5 text-[13px] font-semibold backdrop-blur-md sm:h-12 sm:px-7 sm:text-[14px] ${
              dark
                ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
                : "border-[#1d3557]/15 bg-white/80 text-[#1d3557] hover:bg-white"
            }`}
          >
            Masuk
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-landing-nav"
            aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            className={`vy-btn grid size-10 place-items-center rounded-full border backdrop-blur-md lg:hidden ${
              dark
                ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
                : "border-[#1d3557]/15 bg-white/80 text-[#1d3557] hover:bg-white"
            }`}
          >
            {mobileMenuOpen ? (
              <X className="size-4" aria-hidden="true" />
            ) : (
              <Menu className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* MengTo scroll-progress-timeline: indikator progres gulir compositor-only */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] ${
          dark ? "bg-white/10" : "bg-[#1d3557]/8"
        }`}
      >
        <div
          ref={progressBarRef}
          className={`header-scroll-bar h-full w-full ${
            dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"
          }`}
          style={{ transform: "scaleX(0)" }}
        />
      </div>

      {/* Menu laci seluler dengan skala dari tombol pemicu kanan atas */}
      <div
        id="mobile-landing-nav"
        data-open={mobileMenuOpen ? "true" : "false"}
        aria-hidden={!mobileMenuOpen}
        className={`vy-mobile-drawer absolute inset-x-4 top-[calc(100%+0.5rem)] rounded-2xl border p-4 shadow-xl lg:hidden ${
          dark
            ? "border-[#2d4666] bg-[#132947] text-white"
            : "border-[#d7e6ec] bg-white text-[#1d3557]"
        }`}
      >
        <nav aria-label="Navigasi seluler" className="grid gap-1">
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors ${
                dark ? "hover:bg-white/10" : "hover:bg-[#eaf5f7]"
              }`}
            >
              <span>{item.label}</span>
              <span aria-hidden="true" className={dark ? "text-[#8fcdf3]" : "text-[#4169e1]"}>
                →
              </span>
            </a>
          ))}
        </nav>

        <div
          className={`mt-3 flex items-center justify-between border-t pt-3 ${
            dark ? "border-[#2d4666]" : "border-[#d7e6ec]"
          }`}
        >
          <span className={`text-xs font-medium ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
            Animasi situs
          </span>
          <button
            type="button"
            onClick={onToggleMotion}
            className={`vy-btn inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold ${
              dark
                ? "border-[#2d4666] bg-[#1d3557] text-white"
                : "border-[#d7e6ec] bg-[#f8fcfd] text-[#1d3557]"
            }`}
          >
            {motionReduced ? "Animasi nonaktif" : "Animasi aktif"}
          </button>
        </div>
      </div>
    </header>
  );
}
