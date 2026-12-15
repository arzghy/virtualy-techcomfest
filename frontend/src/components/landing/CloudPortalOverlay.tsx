// Header undangan terpusat, mode statis reduced-motion, CTA taktil, dan HUD bawah ramah mobile.
"use client";

import { ArrowDown, Maximize2 } from "lucide-react";

interface CloudPortalOverlayProps {
  dark: boolean;
  reducedMotion: boolean;
  inviteOpacity: number;
  inviteLiftPx: number;
  inviteInteractive: boolean;
  scrollCueProgress: number;
  storeInteractive: boolean;
  hudOpacity: number;
  onScrollToStore: () => void;
  onTriggerTeleport: () => void;
}

export function CloudPortalOverlay({
  dark,
  reducedMotion,
  inviteOpacity,
  inviteLiftPx,
  inviteInteractive,
  scrollCueProgress,
  storeInteractive,
  hudOpacity,
  onScrollToStore,
  onTriggerTeleport,
}: CloudPortalOverlayProps) {
  return (
    <>
      {reducedMotion ? (
        <div className="pointer-events-none absolute inset-x-0 top-20 z-30 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-3 rounded-full border border-white/25 bg-[#101c34]/80 px-5 py-2.5 text-white shadow-lg backdrop-blur-xl">
            <h2 id="teleport-title" className="text-sm font-semibold tracking-[-0.01em] sm:text-base">
              Masuk dan kelilingi butiknya.
            </h2>
            <button
              type="button"
              onClick={onTriggerTeleport}
              className="vy-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#4169e1] px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#3558c7] active:scale-[0.97]"
            >
              <Maximize2 className="size-3.5" aria-hidden="true" />
              <span>Mode layar penuh</span>
            </button>
          </div>
        </div>
      ) : (
        <div
          aria-hidden={!inviteInteractive}
          inert={!inviteInteractive}
          className="teleport-portal-header z-30 text-center"
          style={{
            opacity: inviteOpacity,
            transform: `translate3d(-50%, -${inviteLiftPx}px, 0)`,
            pointerEvents: inviteInteractive ? "auto" : "none",
          }}
        >
          <p
            className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${
              dark ? "text-[#8fcdf3]/90" : "text-[#4169e1]"
            }`}
          >
            Simulasi Butik
          </p>

          <h2
            id="teleport-title"
            className={`mt-3 text-balance text-[28px] font-bold leading-[1.08] tracking-[-0.035em] sm:text-[52px] sm:leading-[1.06] ${
              dark ? "text-white" : "text-[#1d3557]"
            }`}
          >
            Masuk dan kelilingi butiknya.
          </h2>

          <p
            className={`mx-auto mt-3.5 max-w-[42ch] text-pretty text-[14px] leading-[1.62] [overflow-wrap:anywhere] sm:text-[15.5px] ${
              dark ? "text-[#c4d3e1]" : "text-[#42556b]"
            }`}
          >
            Gulir ke bawah untuk menyibak awan, lalu susuri rak koleksi dan lihat tiap pakaian dari dekat.
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 sm:mt-6 sm:gap-3">
            <button
              type="button"
              onClick={onScrollToStore}
              className="vy-btn hero-cta-sheen group inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[#4169e1] px-6 text-[13.5px] font-semibold text-white shadow-[0_10px_24px_-6px_rgba(65,105,225,0.38)] transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#3558c7] active:scale-[0.97]"
            >
              <span>Jelajahi butik</span>
              <ArrowDown
                className="cloud-cta-arrow size-4 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={onTriggerTeleport}
              className={`vy-btn group inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border px-5 text-[13.5px] font-medium backdrop-blur-md transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] ${
                dark
                  ? "border-white/15 bg-[#14171f]/70 text-white/95 hover:border-[#8fcdf3]/60 hover:bg-[#1a1f2b]"
                  : "border-[#1d3557]/15 bg-white/75 text-[#1d3557] hover:border-[#4169e1]/45 hover:bg-white"
              }`}
            >
              <Maximize2
                className="cloud-cta-expand size-3.5 opacity-75 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                aria-hidden="true"
              />
              <span>Mode layar penuh</span>
            </button>
          </div>

          <div className="mx-auto mt-6 flex flex-col items-center gap-2">
            <span
              className={`text-[11px] font-medium tracking-[0.04em] ${
                dark ? "text-[#9fb2c5]" : "text-[#5a6f85]"
              }`}
            >
              Gulir perlahan ke bawah
            </span>
            <div
              className={`h-[3.5px] w-36 overflow-hidden rounded-full ${
                dark ? "bg-white/25" : "bg-[#1d3557]/20"
              }`}
            >
              <div
                className={`h-full w-full origin-left rounded-full will-change-transform ${
                  dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"
                }`}
                style={{ transform: `scaleX(${scrollCueProgress.toFixed(4)})` }}
              />
            </div>
          </div>
        </div>
      )}

      {hudOpacity > 0.01 && (
        <div
          aria-hidden={!storeInteractive}
          inert={!storeInteractive}
          className="pointer-events-none absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center justify-center gap-3 pl-4 pr-24 will-change-[opacity,transform] sm:bottom-5 sm:px-4"
          style={{
            opacity: hudOpacity,
            transform: `translate3d(0, ${((1 - hudOpacity) * 8).toFixed(1)}px, 0)`,
          }}
        >
          <button
            type="button"
            onClick={onTriggerTeleport}
            className={`vy-btn inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/20 bg-[#12151c]/85 px-5 text-xs font-semibold text-white shadow-lg backdrop-blur-xl transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#1e2330] active:scale-[0.97] ${
              storeInteractive ? "pointer-events-auto" : "pointer-events-none"
            }`}
          >
            <span>Layar penuh</span>
            <span aria-hidden="true">↗</span>
          </button>
          <span className="hidden rounded-full border border-white/15 bg-[#12151c]/80 px-4 py-2.5 text-xs text-white/85 backdrop-blur-xl sm:inline-flex">
            Gulir terus ke bawah untuk footer ↓
          </span>
        </div>
      )}
    </>
  );
}
