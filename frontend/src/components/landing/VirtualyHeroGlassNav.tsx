/** Navbar kapsul glassmorphism satu skema warna konsisten dengan logo putih & #8FCDF3 serta pil aktif spring. */
"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Moon, Pause, Play, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import type { AuthNavUser } from "@/lib/user-display";
import type { ThemeMode } from "./boutique-scene";
import { LandingAccountMenu } from "./LandingAccountMenu";
import {
  LANDING_NAV_ITEMS,
  LandingWordmark,
  type LandingNavId,
} from "./LandingHeaderControls";
import { VirtualyNavDrawer } from "./VirtualyNavDrawer";

export default function VirtualyHeroGlassNav({
  visible = true,
  mode,
  activeSection,
  motionReduced,
  audioPlaying,
  user = null,
  signingOut = false,
  onSignOut,
  onToggleAudio,
  onToggleMode,
}: {
  visible?: boolean;
  pastHero?: boolean;
  overDarkSurface?: boolean;
  mode: ThemeMode;
  activeSection: LandingNavId;
  motionReduced: boolean;
  audioPlaying: boolean;
  user?: AuthNavUser | null;
  signingOut?: boolean;
  onSignOut?: () => void;
  onToggleAudio: () => void;
  onToggleMode: () => void;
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

  if (!visible) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-[max(0.875rem,env(safe-area-inset-top))] z-50 -translate-y-4 px-3 opacity-0 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] sm:top-5 sm:px-6"
      />
    );
  }

  const glassBtn =
    "border-white/25 bg-white/15 text-white backdrop-blur-md transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-white/45 hover:bg-white/25 active:scale-[0.97]";

  return (
    <motion.nav
      aria-label="Navigasi utama Virtualy"
      initial={motionReduced ? false : { y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.42, ease: [0.23, 1, 0.32, 1] }}
      className="fixed inset-x-0 top-[max(0.875rem,env(safe-area-inset-top))] z-50 px-3 sm:top-5 sm:px-6"
    >
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-2 rounded-full border border-white/25 bg-[#10131a]/60 p-2 px-3.5 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-xl backdrop-saturate-150 sm:gap-3 sm:px-4">
          <a
            href="#toko"
            aria-label="Virtualy, kembali ke atas"
            className="font-brand pl-1.5 text-[22px] font-bold leading-none tracking-[-0.035em] text-white transition-opacity duration-150 hover:opacity-90"
          >
            <LandingWordmark dotClassName="text-[#8fcdf3]" />
          </a>

          <div className="hidden items-center gap-1 md:flex">
            {LANDING_NAV_ITEMS.map((item) => {
              const active = activeSection === item.id;
              return (
                <a
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "location" : undefined}
                  className={`relative rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors duration-150 ${
                    active ? "text-white" : "text-white/75 hover:text-white"
                  }`}
                >
                  {active &&
                    (motionReduced ? (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border border-white/20 bg-white/20"
                      />
                    ) : (
                      <motion.span
                        layoutId="nav-active-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full border border-white/20 bg-white/20"
                      />
                    ))}
                  <span className="relative z-10">{item.label}</span>
                </a>
              );
            })}
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              data-audio-toggle="true"
              onClick={onToggleAudio}
              aria-pressed={audioPlaying}
              aria-label={audioPlaying ? "Jeda audio latar" : "Putar audio latar"}
              title={audioPlaying ? "Jeda audio latar" : "Putar audio latar"}
              className={`vy-btn grid size-10 place-items-center rounded-full border ${
                audioPlaying
                  ? "border-white/50 bg-white/25 text-white transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-white/30 active:scale-[0.97]"
                  : glassBtn
              }`}
            >
              {audioPlaying ? (
                <Pause className="size-4 text-white" aria-hidden="true" />
              ) : (
                <Play className="size-4 translate-x-[0.5px] text-white" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMode}
              aria-pressed={dark}
              aria-label={dark ? "Ganti suasana ke mode pagi" : "Ganti suasana ke mode malam"}
              title={dark ? "Mode pagi" : "Mode malam"}
              className={`vy-btn grid size-10 place-items-center rounded-full border ${glassBtn}`}
            >
              {dark ? (
                <Sun className="size-4 text-white" aria-hidden="true" />
              ) : (
                <Moon className="size-[18px] text-white" strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>

            {user ? (
              <LandingAccountMenu
                user={user}
                signingOut={signingOut}
                onSignOut={onSignOut ?? (() => {})}
              />
            ) : (
              <Link
                href="/login"
                className="vy-btn rounded-full bg-[#4169e1] px-5 py-2 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#3558c7] active:scale-[0.97]"
              >
                Masuk
              </Link>
            )}
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            <button
              type="button"
              data-audio-toggle="true"
              onClick={onToggleAudio}
              aria-pressed={audioPlaying}
              aria-label={audioPlaying ? "Jeda audio latar" : "Putar audio latar"}
              className={`vy-btn grid size-10 place-items-center rounded-full border ${
                audioPlaying
                  ? "border-white/50 bg-white/25 text-white transition-[transform,background-color] duration-150 active:scale-[0.97]"
                  : glassBtn
              }`}
            >
              {audioPlaying ? (
                <Pause className="size-3.5 text-white" />
              ) : (
                <Play className="size-3.5 translate-x-[0.5px] text-white" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleMode}
              aria-pressed={dark}
              aria-label={dark ? "Ganti ke mode pagi" : "Ganti ke mode malam"}
              className={`vy-btn grid size-10 place-items-center rounded-full border ${glassBtn}`}
            >
              {dark ? (
                <Sun className="size-4 text-white" aria-hidden="true" />
              ) : (
                <Moon className="size-[18px] text-white" strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label="Buka atau tutup menu navigasi"
              className="flex size-10 flex-col items-center justify-center gap-[5px] transition-transform duration-150 active:scale-[0.95]"
            >
              <span
                className={`block h-[2px] w-5 bg-white transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  menuOpen ? "translate-y-[7px] rotate-45" : ""
                }`}
              />
              <span
                className={`block h-[2px] w-5 bg-white transition-opacity duration-200 ${
                  menuOpen ? "opacity-0" : ""
                }`}
              />
              <span
                className={`block h-[2px] w-5 bg-white transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                  menuOpen ? "-translate-y-[7px] -rotate-45" : ""
                }`}
              />
            </button>
          </div>
        </div>

        <VirtualyNavDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          user={user}
          signingOut={signingOut}
          onSignOut={onSignOut}
        />
      </div>
    </motion.nav>
  );
}
