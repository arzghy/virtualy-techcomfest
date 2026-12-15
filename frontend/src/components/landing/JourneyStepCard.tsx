// Kartu langkah interaktif bagian Alur (01–04) di dalam Paviliun Royal Blue dengan kontras tinggi.
"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { MouseEvent } from "react";

export const JOURNEY_STEPS = [
  {
    num: "01",
    tag: "Peta Spasial",
    title: "Temukan Toko",
    desc: "Jelajahi peta untuk menemukan toko dan brand fesyen UMKM terdekat.",
    href: "#for-shops",
  },
  {
    num: "02",
    tag: "Etalase 3D",
    title: "Masuk Rak 3D",
    desc: "Telusuri rak virtual untuk melihat bahan, warna, dan detail potongan.",
    href: "#teleport-toko",
  },
  {
    num: "03",
    tag: "AR Fitting",
    title: "Coba di Browser",
    desc: "Padu padankan warna serta ukuran lewat AR sebelum berkunjung.",
    href: "#fitting",
  },
  {
    num: "04",
    tag: "Pickup Pass",
    title: "Ambil di Toko",
    desc: "Selesaikan pembayaran aman, lalu tunjukkan pass digital di toko.",
    href: "#pickup",
  },
] as const;

export type JourneyStep = (typeof JOURNEY_STEPS)[number];

export function JourneyStepCard({
  step,
  index,
  activeStep,
  dark,
  motionReduced,
  onSelectStep,
}: {
  step: JourneyStep;
  index: number;
  activeStep: number;
  dark: boolean;
  motionReduced: boolean;
  onSelectStep: (index: number) => void;
}) {
  const isActive = index === activeStep;
  const isCompleted = index < activeStep;
  const isUpcoming = !motionReduced && index > activeStep;
  const onLightCard = isActive && !dark;

  const handlePointerMove = (event: MouseEvent<HTMLAnchorElement>) => {
    if (motionReduced) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isUpcoming) {
      event.preventDefault();
      onSelectStep(index);
    }
  };

  const cardSurface = isActive
    ? dark
      ? "border-[#8fcdf3]/75 bg-[#1c2f57] text-white opacity-100 translate-y-0 scale-100 shadow-[0_20px_44px_-16px_rgba(8,14,32,0.55)]"
      : "border-white bg-white text-[#1d3557] opacity-100 translate-y-0 scale-100 shadow-[0_20px_44px_-16px_rgba(12,24,60,0.42)]"
    : isCompleted
      ? "border-white/30 bg-white/15 text-white opacity-90 translate-y-0 scale-100 backdrop-blur-md hover:border-white/55 hover:bg-white/25"
      : isUpcoming
        ? "border-white/20 bg-white/10 text-white/75 opacity-45 translate-y-4 scale-[0.97] backdrop-blur-sm hover:opacity-75"
        : "border-white/30 bg-white/15 text-white opacity-100 translate-y-0 scale-100 hover:border-white/55 hover:bg-white/20";

  const numberPill = isActive
    ? dark
      ? "border-[#8fcdf3] bg-[#8fcdf3] text-[#0c172b]"
      : "border-[#4169e1] bg-[#4169e1] text-white"
    : isCompleted
      ? "border-white/45 bg-white/25 text-white"
      : "border-white/25 bg-white/15 text-white/85";

  return (
    <a
      href={step.href}
      aria-current={isActive ? "step" : undefined}
      onFocus={() => motionReduced && onSelectStep(index)}
      onMouseEnter={() => motionReduced && onSelectStep(index)}
      onMouseMove={handlePointerMove}
      onClick={handleClick}
      className={`vy-btn group relative flex h-full flex-col justify-between overflow-hidden rounded-[20px] border p-3 text-left transition-[transform,opacity,border-color,background-color,box-shadow] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:p-5 ${cardSurface}`}
    >
      {!motionReduced && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{
            background: onLightCard
              ? "radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(143, 205, 243, 0.24), transparent 72%)"
              : "radial-gradient(240px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgba(207, 239, 242, 0.16), transparent 72%)",
          }}
        />
      )}

      {isActive &&
        (motionReduced ? (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[20px] ${
              dark ? "bg-[#8fcdf3]/10" : "bg-[#cfeff2]/20"
            }`}
          />
        ) : (
          <motion.span
            layoutId="journey-active-card-bg"
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-[20px] ${
              dark ? "bg-[#8fcdf3]/10" : "bg-[#cfeff2]/20"
            }`}
          />
        ))}

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-grid size-8 shrink-0 place-items-center rounded-full border text-[11px] font-semibold tabular-nums transition-colors duration-200 sm:size-9 ${numberPill}`}
          >
            {step.num}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] ${
              onLightCard
                ? "text-[#4169e1]"
                : isActive
                  ? "text-[#8fcdf3]"
                  : "text-[#cfeff2]/85"
            }`}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className={`size-1.5 rounded-full ${onLightCard ? "bg-[#4169e1]" : "bg-[#8fcdf3]"}`}
              />
            )}
            {step.tag}
          </span>
        </div>

        <ArrowUpRight
          aria-hidden="true"
          className={`size-4 transition-[transform,opacity,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            onLightCard
              ? "translate-x-0.5 -translate-y-0.5 text-[#4169e1]"
              : isActive
                ? "translate-x-0.5 -translate-y-0.5 text-[#8fcdf3]"
                : "text-white/55 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white"
          }`}
        />
      </div>

      <div className={`relative z-10 ${isActive || motionReduced ? "mt-2.5 sm:mt-5" : "mt-1.5 sm:mt-5"}`}>
        <h3
          className={`text-[15px] font-semibold leading-[1.35] sm:text-[15.5px] ${
            onLightCard ? "text-[#1d3557]" : "text-white"
          }`}
        >
          {step.title}
        </h3>
        <p
          className={`mt-1 text-[12px] leading-[1.5] sm:mt-1.5 sm:text-[12.5px] sm:leading-[1.55] ${
            isActive || motionReduced ? "block" : "hidden sm:block"
          } ${onLightCard ? "text-[#485c73]" : "text-[#dceefc]"}`}
        >
          {step.desc}
        </p>
      </div>

      <span
        aria-hidden="true"
        className={`relative z-10 mt-3 block h-[2px] w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] sm:mt-4 ${
          onLightCard ? "bg-[#4169e1]" : "bg-[#8fcdf3]"
        } ${isActive ? "scale-x-100" : isCompleted ? "scale-x-[0.32] opacity-65" : "scale-x-0"}`}
      />
    </a>
  );
}
