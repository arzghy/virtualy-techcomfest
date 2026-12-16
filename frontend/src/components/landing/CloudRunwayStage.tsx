/** Panggung sticky Cloud Teleport: awan menyibak membuka butik 3D lalu menutup singkat menuju footer. */
"use client";

import { useState } from "react";
import { CloudBirdsFlight } from "./CloudBirdsFlight";
import { CloudCanopyLayers } from "./CloudCanopyLayers";
import { CloudPortalOverlay } from "./CloudPortalOverlay";
import { EmbeddedSimulation, type TeleportPhase } from "./CloudTeleportVeil";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export default function CloudRunwayStage({
  dark,
  phase,
  progress,
  exitProgress,
  easedProgress,
  warpProgress,
  reducedMotion,
  inlineSimMounted,
  inlineSimReady,
  onInlineSimReady,
  onInlineSimExit,
  onTriggerTeleport,
  onScrollToStore,
}: {
  dark: boolean;
  phase: TeleportPhase;
  progress: number;
  exitProgress: number;
  easedProgress: number;
  warpProgress: number;
  reducedMotion: boolean;
  inlineSimMounted: boolean;
  inlineSimReady: boolean;
  onInlineSimReady: () => void;
  onInlineSimExit: () => void;
  onTriggerTeleport: () => void;
  onScrollToStore: () => void;
}) {
  const [portraitBlocked, setPortraitBlocked] = useState(false);
  const openPortal = reducedMotion ? 1 : clamp((easedProgress - 0.28) / 0.42);
  const exitEase = reducedMotion ? 0 : 1 - Math.pow(1 - exitProgress, 2.1);
  const closePortal = reducedMotion ? 0 : clamp((exitProgress - 0.08) / 0.76);
  const portalOpen = openPortal * (1 - closePortal);
  const openStoreOpacity = reducedMotion ? 1 : clamp((easedProgress - 0.24) / 0.26);
  const closeStoreFade = reducedMotion
    ? clamp(1 - exitProgress)
    : clamp(1 - (exitProgress - 0.16) / 0.62);
  const storeOpacity = openStoreOpacity * closeStoreFade;
  const storeInteractive = openPortal > 0.85 && exitProgress < 0.22 && phase === "idle";
  const hudOpacity = openPortal > 0.82 && phase === "idle" ? clamp(1 - exitProgress / 0.34) : 0;
  const cloudProgress = reducedMotion ? 1 : easedProgress * (1 - exitEase);
  const recedeScale = reducedMotion ? 1 : 1 - exitProgress * 0.04;
  const recedeY = reducedMotion ? 0 : -exitProgress * 12;
  const exitMistOpacity = reducedMotion ? exitProgress : clamp((exitProgress - 0.22) / 0.68);

  const topInset = (1 - portalOpen) * 24;
  const sideInset = (1 - portalOpen) * 10;
  const bottomInset = (1 - portalOpen) * 8;
  const portalRadius = Math.round((1 - portalOpen) * 28);
  const portalScale = 1.06 - portalOpen * 0.06;

  const inviteFade = clamp(1 - (easedProgress - 0.14) / 0.26);
  const scrollCueProgress = clamp(0.08 + (easedProgress / 0.36) * 0.92);
  const inviteOpacity =
    phase !== "idle" ? Math.max(0, 1 - warpProgress * 2.1) : reducedMotion ? 0 : inviteFade;
  const inviteLiftPx = Math.round(easedProgress * 60);
  const inviteInteractive = phase === "idle" && inviteOpacity > 0.12;
  const rimOpacity = reducedMotion ? 0 : Math.sin(portalOpen * Math.PI) * 0.88;
  const veilMistOpacity = (1 - portalOpen) * (dark ? 0.36 : 0.26);

  return (
    <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
      {/* Atmosfer langit saat awan masih menutup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: 1 - portalOpen * 0.75,
          background: dark
            ? "radial-gradient(ellipse at 50% 18%, rgba(143, 205, 243, 0.14), transparent 48%), radial-gradient(ellipse at 50% 100%, rgba(65, 105, 225, 0.18), transparent 64%)"
            : "radial-gradient(ellipse at 50% 14%, rgba(255, 255, 255, 0.76), transparent 52%), radial-gradient(ellipse at 50% 96%, rgba(143, 205, 243, 0.32), transparent 64%)",
        }}
      />

      {/* Portal Toko Virtual 3D: muncul perlahan dari balik celah awan yang tersibak */}
      <div
        aria-hidden={!storeInteractive}
        className={`absolute inset-0 z-10 overflow-hidden bg-[#0e1218] will-change-[clip-path,transform,opacity] ${
          storeInteractive ? "pointer-events-auto" : "pointer-events-none"
        }`}
        style={{
          opacity: storeOpacity,
          clipPath: `inset(${topInset.toFixed(2)}% ${sideInset.toFixed(2)}% ${bottomInset.toFixed(2)}% ${sideInset.toFixed(2)}% round ${portalRadius}px)`,
          transform: `translate3d(0, ${recedeY.toFixed(1)}px, 0) scale(${(portalScale * recedeScale).toFixed(4)})`,
        }}
      >
        {inlineSimMounted && (
          <EmbeddedSimulation
            onExit={onInlineSimExit}
            onReady={onInlineSimReady}
            enforceLandscape
            landscapeGuardVariant="inline"
            onPortraitBlockedChange={setPortraitBlocked}
            tourReady={storeInteractive}
          />
        )}
        {!inlineSimReady && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#0e1218] text-sm text-white/75">
            Memuat ruang toko virtual 3D…
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d1829]/45 via-transparent to-[#8fcdf3]/20"
          style={{ opacity: veilMistOpacity }}
        />
      </div>

      {/* Langit penutup halus di belakang kanopi awan saat keluar menuju footer */}
      {exitEase > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[12] will-change-[opacity]"
          style={{
            opacity: exitEase * 0.96,
            background: dark
              ? "linear-gradient(180deg, #0b0d11 0%, #111622 52%, #182030 100%)"
              : "linear-gradient(180deg, #faf8f4 0%, #eaf3f9 52%, #dcecf7 100%)",
          }}
        />
      )}

      {/* Pendar cahaya GPU-only saat belahan awan membuka ke butik */}
      {rimOpacity > 0.02 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[15] will-change-[transform,opacity]"
          style={{
            opacity: rimOpacity * 0.7,
            transform: `scale(${(0.88 + portalOpen * 0.12).toFixed(4)})`,
            background: dark
              ? "radial-gradient(ellipse 68% 60% at 50% 50%, transparent 56%, rgba(143, 205, 243, 0.22) 86%, transparent 100%)"
              : "radial-gradient(ellipse 68% 60% at 50% 50%, transparent 58%, rgba(255, 255, 255, 0.55) 86%, transparent 100%)",
          }}
        />
      )}

      <CloudCanopyLayers dark={dark} easedProgress={cloudProgress} portalOpen={portalOpen} />

      <CloudBirdsFlight dark={dark} easedProgress={easedProgress} reducedMotion={reducedMotion} />

      {/* Lelehan tepi bawah awan agar menyatu mulus ke kanvas footer */}
      {exitMistOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[24] will-change-[opacity]"
          style={{
            opacity: exitMistOpacity,
            background: reducedMotion
              ? dark
                ? "#0b0d11"
                : "#f1ece1"
              : dark
                ? "linear-gradient(180deg, transparent 52%, rgba(11, 13, 17, 0.8) 84%, #0b0d11 100%)"
                : "linear-gradient(180deg, transparent 52%, rgba(241, 236, 225, 0.78) 84%, #f1ece1 100%)",
          }}
        />
      )}

      <CloudPortalOverlay
        dark={dark}
        reducedMotion={reducedMotion}
        inviteOpacity={inviteOpacity}
        inviteLiftPx={inviteLiftPx}
        inviteInteractive={inviteInteractive}
        scrollCueProgress={scrollCueProgress}
        storeInteractive={storeInteractive}
        hudOpacity={portraitBlocked ? 0 : hudOpacity}
        onScrollToStore={onScrollToStore}
        onTriggerTeleport={onTriggerTeleport}
      />
    </div>
  );
}
