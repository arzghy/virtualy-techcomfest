"use client";

import type { LandingNavId } from "./Hero";

type ChapterHudItem = {
  id: Exclude<LandingNavId, "toko"> | "pickup";
  code: string;
  label: string;
  href: string;
};

const CHAPTERS: ChapterHudItem[] = [
  { id: "journey", code: "01", label: "Alur", href: "#journey" },
  { id: "for-shops", code: "02", label: "Etalase", href: "#for-shops" },
  { id: "fitting", code: "03", label: "Try-On AI", href: "#fitting" },
  { id: "pickup", code: "04", label: "Pickup", href: "#pickup" },
  { id: "virty", code: "05", label: "Virty AI", href: "#virty" },
  { id: "faq", code: "06", label: "FAQ", href: "#faq" },
  { id: "teleport-toko", code: "07", label: "Simulasi 3D", href: "#teleport-toko" },
];

export default function WayfindingHud({
  visible,
  activeSection,
  dark,
}: {
  visible: boolean;
  activeSection: LandingNavId | "pickup";
  dark: boolean;
}) {
  if (!visible) return null;

  const activeIndex = Math.max(
    0,
    CHAPTERS.findIndex((item) => item.id === activeSection),
  );
  const current = CHAPTERS[activeIndex] ?? CHAPTERS[0];

  return (
    <aside
      aria-label="Penunjuk bab halaman"
      className={`fixed bottom-5 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-4 rounded-full border px-4 py-2 shadow-lg backdrop-blur-md transition-opacity duration-200 lg:flex ${
        dark
          ? "border-white/15 bg-[#12151c]/90 text-white"
          : "border-[#d7e6ec] bg-white/90 text-[#1d3557]"
      }`}
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold">
        <span className="rounded-[5px] bg-[#4169e1] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
          {current.code}
        </span>
        <span className="whitespace-nowrap">{current.label}</span>
      </div>

      <div className="flex items-center gap-1.5" role="navigation" aria-label="Lompat ke bab">
        {CHAPTERS.map((chapter, idx) => {
          const isCurrent = idx === activeIndex;
          const isCompleted = idx < activeIndex;
          return (
            <a
              key={chapter.id}
              href={chapter.href}
              title={`${chapter.code} · ${chapter.label}`}
              aria-label={`Lompat ke bab ${chapter.code} ${chapter.label}`}
              aria-current={isCurrent ? "step" : undefined}
              className="grid size-5 place-items-center rounded-[4px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-cornflower"
            >
              <span
                className={`block h-2.5 w-2.5 rounded-[3px] transition-transform duration-150 ${
                  isCurrent
                    ? "scale-125 bg-[#4169e1]"
                    : isCompleted
                      ? "bg-[#8fcdf3]"
                      : dark
                        ? "bg-[#2d4666]"
                        : "bg-[#d7e6ec]"
                }`}
              />
            </a>
          );
        })}
      </div>

      <a
        href="#teleport-toko"
        className={`vy-btn vy-link-arrow inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold ${
          dark
            ? "bg-[#1e2430] text-[#8fcdf3] hover:bg-[#272e3d]"
            : "bg-[#8fcdf3]/25 text-[#1d3557] hover:bg-[#8fcdf3]/45"
        }`}
      >
        <span>Demo 3D</span>
        <span className="vy-arrow" aria-hidden="true">↗</span>
      </a>
    </aside>
  );
}
