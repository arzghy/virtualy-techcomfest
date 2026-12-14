/** Navbar kapsul melayang bergaya referensi Kelo untuk identitas Virtualy setelah melewati hero. */
"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ThemeMode } from "./boutique-scene";
import {
  LANDING_NAV_ITEMS,
  LandingWordmark,
  MotionToggle,
  ThemeToggle,
  type LandingNavId,
} from "./LandingHeaderControls";

export default function LandingNavPill({
  visible,
  mode,
  activeSection,
  motionReduced,
  onToggleMode,
  onToggleMotion,
}: {
  visible: boolean;
  mode: ThemeMode;
  activeSection: LandingNavId;
  motionReduced: boolean;
  onToggleMode: () => void;
  onToggleMotion: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dark = mode === "dark";

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header
      aria-hidden={!visible}
      className={`fixed inset-x-0 top-5 z-50 px-4 transition-all duration-300 sm:px-6 ${
        visible
          ? "pointer-events-auto translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-4 opacity-0"
      }`}
      style={{ transitionTimingFunction: "var(--ease-out)" }}
    >
      <div className="mx-auto max-w-5xl">
        <div
          className={`flex items-center justify-between gap-3 rounded-full border px-4 py-2 backdrop-blur-xl transition-colors duration-200 sm:px-5 ${
            dark
              ? "border-white/15 bg-[#0d1829]/85 text-white shadow-[0_14px_36px_rgba(0,0,0,0.42)]"
              : "border-[#1d3557]/12 bg-white/90 text-[#1d3557] shadow-[0_14px_36px_rgba(29,53,87,0.12)]"
          }`}
        >
          <a
            href="#toko"
            aria-label="Virtualy, kembali ke bagian atas"
            className="font-brand pl-1 text-[21px] font-bold leading-none tracking-[-0.035em]"
          >
            <LandingWordmark dotClassName={dark ? "text-[#8fcdf3]" : "text-[#4169e1]"} />
          </a>

          <nav aria-label="Navigasi utama Virtualy" className="hidden items-center gap-6 lg:flex">
            {LANDING_NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "location" : undefined}
                  className={`relative py-1 text-[13px] transition-colors ${
                    active
                      ? dark
                        ? "font-semibold text-white"
                        : "font-semibold text-[#1d3557]"
                      : dark
                        ? "font-medium text-white/70 hover:text-white"
                        : "font-medium text-[#1d3557]/75 hover:text-[#1d3557]"
                  }`}
                >
                  {item.label}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-x-0 -bottom-0.5 h-[2px] origin-left rounded-full transition-transform duration-200 ${
                      dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"
                    } ${active ? "scale-x-100" : "scale-x-0"}`}
                  />
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <MotionToggle motionReduced={motionReduced} onToggle={onToggleMotion} dark={dark} />
            </div>
            <ThemeToggle mode={mode} onToggle={onToggleMode} />
            <Link
              href="/login"
              className="vy-btn inline-flex h-9 items-center justify-center rounded-full bg-[#4169e1] px-4 text-[13px] font-semibold text-white hover:bg-[#3457c9] sm:h-10 sm:px-5"
            >
              Masuk
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
              className={`vy-btn grid size-9 place-items-center rounded-full border lg:hidden ${
                dark
                  ? "border-white/20 bg-white/10 text-white"
                  : "border-[#1d3557]/15 bg-[#f8fcfd] text-[#1d3557]"
              }`}
            >
              {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        <div
          data-open={menuOpen ? "true" : "false"}
          aria-hidden={!menuOpen}
          className={`vy-mobile-drawer mt-2 rounded-2xl border p-4 backdrop-blur-xl lg:hidden ${
            dark
              ? "border-white/15 bg-[#0d1829]/95 text-white shadow-2xl"
              : "border-[#1d3557]/12 bg-white/95 text-[#1d3557] shadow-xl"
          }`}
        >
          <nav aria-label="Navigasi seluler Virtualy" className="grid gap-1">
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`flex min-h-[44px] items-center justify-between rounded-xl px-3.5 text-sm font-medium ${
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
        </div>
      </div>
    </header>
  );
}
