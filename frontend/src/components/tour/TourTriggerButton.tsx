// Tombol pemanggil ulang panduan interaktif untuk header halaman Virtualy.
"use client";

import { HelpCircle } from "lucide-react";
import { triggerSpotlightTour } from "./useSpotlightTour";

export function TourTriggerButton({
  tourKey,
  label = "Panduan halaman",
  className,
}: {
  tourKey: string;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => triggerSpotlightTour(tourKey)}
      aria-label={label}
      title={label}
      className={
        className ??
        "grid size-9 place-items-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition-[transform,background-color,border-color] duration-150 hover:border-white/45 hover:bg-white/25 active:scale-[0.97] sm:size-10"
      }
    >
      <HelpCircle className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
}
