/** Tombol kontrol tema, saklar animasi situs, wordmark, dan daftar tautan navigasi header. */
"use client";

import { Moon } from "lucide-react";
import type { ThemeMode } from "./boutique-scene";

export type LandingNavId =
  | "toko"
  | "teleport-toko"
  | "journey"
  | "for-shops"
  | "fitting"
  | "virty"
  | "faq";

export const LANDING_NAV_ITEMS: { id: LandingNavId; href: string; label: string }[] = [
  { id: "teleport-toko", href: "#teleport-toko", label: "Jelajahi" },
  { id: "journey", href: "#journey", label: "Alur" },
  { id: "for-shops", href: "#for-shops", label: "Etalase" },
  { id: "fitting", href: "#fitting", label: "Fitting" },
  { id: "virty", href: "#virty", label: "Virty" },
  { id: "faq", href: "#faq", label: "FAQ" },
];

export function ThemeToggle({ mode, onToggle }: { mode: ThemeMode; onToggle: () => void }) {
  const dark = mode === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={dark}
      aria-label={dark ? "Ganti ke mode pagi" : "Ganti ke mode malam"}
      title={dark ? "Mode pagi" : "Mode malam"}
      className={`vy-btn grid size-10 place-items-center rounded-full border backdrop-blur-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
        dark
          ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
          : "border-[#1d3557]/15 bg-white/70 text-[#1d3557] hover:bg-white"
      }`}
    >
      {dark ? (
        <svg
          viewBox="0 0 24 24"
          width={20}
          height={20}
          className="size-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      ) : (
        <Moon className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
      )}
    </button>
  );
}

export function MotionToggle({
  motionReduced,
  onToggle,
  dark,
}: {
  motionReduced: boolean;
  onToggle: () => void;
  dark: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={!motionReduced}
      aria-label={motionReduced ? "Nyalakan animasi situs" : "Matikan animasi situs"}
      title={motionReduced ? "Nyalakan animasi situs" : "Matikan animasi situs"}
      className={`vy-btn grid size-10 place-items-center rounded-full border backdrop-blur-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
        dark
          ? "border-white/25 bg-white/10 text-white hover:bg-white/20"
          : "border-[#1d3557]/15 bg-white/70 text-[#1d3557] hover:bg-white"
      }`}
    >
      {motionReduced ? (
        <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
          <path d="M7 5.5v13l11-6.5-11-6.5Z" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M9 6v12M15 6v12" />
        </svg>
      )}
    </button>
  );
}

export function LandingWordmark({ dotClassName = "text-sky" }: { dotClassName?: string }) {
  return (
    <>
      virtualy<span className={`inline-block scale-125 font-black ${dotClassName}`}>.</span>
    </>
  );
}
