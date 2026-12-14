/** Tirai splash screen swipeable Royal Blue dengan animasi sutra cahaya, siluet butik, dan progres loading. */
"use client";

import { useEffect, useRef, useState } from "react";
import { LandingWordmark } from "./LandingHeaderControls";

const LOADING_STAGES = [
  "Menyiapkan ruang butik 3D…",
  "Menata koleksi brand lokal…",
  "Membuka pintu virtual…",
] as const;

export default function VirtualySplashDoor({
  ready,
  failed,
  revealing,
  reducedMotion,
  onSkip,
  onFinish,
}: {
  ready: boolean;
  failed: boolean;
  revealing: boolean;
  reducedMotion: boolean;
  onSkip: () => void;
  onFinish: () => void;
}) {
  const [dragOffset, setDragOffset] = useState(0);
  const [stageIndex, setStageIndex] = useState(0);
  const [loadFraction, setLoadFraction] = useState(0.18);
  const dragStartRef = useRef<number | null>(null);

  useEffect(() => {
    if (revealing) {
      setStageIndex(2);
      setLoadFraction(1);
      return;
    }
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const ratio = Math.min(0.92, 0.25 + (elapsed / 950) * 0.67);
      setLoadFraction(ratio);
      if (elapsed > 420) setStageIndex(1);
    }, 60);
    return () => window.clearInterval(timer);
  }, [revealing]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartRef.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current === null) return;
    const delta = e.clientX - dragStartRef.current;
    setDragOffset(Math.min(0, delta));
    if (delta < -64) {
      dragStartRef.current = null;
      onSkip();
    }
  };

  const onPointerUp = () => {
    dragStartRef.current = null;
    if (dragOffset > -64) setDragOffset(0);
  };

  return (
    <div
      className="boutique-door cursor-grab touch-pan-y select-none active:cursor-grabbing"
      data-loading={!ready && !failed}
      data-opening={revealing}
      style={!revealing && dragOffset < 0 ? { transform: `translateX(${dragOffset}px)` } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onTransitionEnd={(event) => {
        if (revealing && event.propertyName === "transform" && event.target === event.currentTarget) {
          onFinish();
        }
      }}
    >
      {/* Lapisan cahaya bergerak & kilau sutra di atas Royal Blue */}
      <div aria-hidden="true" className="splash-aurora pointer-events-none absolute -inset-12" />
      <div aria-hidden="true" className="splash-silk-sweep pointer-events-none absolute -inset-y-24 -inset-x-1/3" />

      <div className="boutique-door__sign">
        {/* Siluet gantungan & lengkung butik yang menggambar diri */}
        <svg
          viewBox="0 0 88 46"
          fill="none"
          stroke="#8FCDF3"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mx-auto mb-5 h-10 w-20"
        >
          <path
            d="M44 6c0-2.8 2.4-4.5 4.8-4.5 2.3 0 4.2 1.7 4.2 3.8 0 2.1-1.7 3.2-4.2 4.3L44 12"
            className="splash-trace-path"
          />
          <path
            d="M44 12 10 30c-3 1.6-2.2 5 1.2 5h65.6c3.4 0 4.2-3.4 1.2-5L44 12Z"
            className="splash-trace-path"
          />
          <path d="M22 42h44" strokeOpacity="0.45" />
        </svg>

        <p className="boutique-door__wordmark font-brand text-[clamp(3.8rem,11vw,8.5rem)] font-bold leading-none tracking-[-0.035em] text-white">
          <LandingWordmark dotClassName="text-[#8fcdf3]" />
        </p>

        <p className="mt-5 text-base text-[#8fcdf3] sm:text-lg">
          Temukan brand lokal di sekitarmu.
        </p>

        {/* Sequence bar loading bergaya benang sutra */}
        <div className="mx-auto mt-6 max-w-[280px]" role="status" aria-live="polite">
          <p key={stageIndex} className="vy-swap-in text-xs font-medium tracking-[0.04em] text-white/90">
            {LOADING_STAGES[stageIndex]}
          </p>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className={`h-full w-full origin-left rounded-full bg-[#8fcdf3] ${
                reducedMotion ? "" : "transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
              }`}
              style={{ transform: `scaleX(${loadFraction})` }}
            />
          </div>
        </div>

        {!revealing && (
          <button
            type="button"
            className="vy-btn mx-auto mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/35 bg-white/10 px-6 text-sm font-medium text-white backdrop-blur-md hover:border-[#8fcdf3] hover:bg-white/20"
            onClick={onSkip}
          >
            <span>Geser atau klik untuk masuk</span>
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </div>
  );
}
