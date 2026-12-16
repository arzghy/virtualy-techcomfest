/** Pembungkus simulasi butik 3D tertanam untuk panggung awan dan dialog layar penuh. */
"use client";

import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import "@/components/boutique/boutique.css";

export default function EmbeddedSimulation({
  onExit,
  onReady,
  enforceLandscape = true,
  landscapeGuardVariant,
  onPortraitBlockedChange,
  tourReady,
}: {
  onExit: () => void;
  onReady?: () => void;
  enforceLandscape?: boolean;
  landscapeGuardVariant?: "inline" | "fullscreen";
  onPortraitBlockedChange?: (blocked: boolean) => void;
  tourReady?: boolean;
}) {
  return (
    <BoutiqueExperience
      embedded
      onExit={onExit}
      onReady={onReady}
      enforceLandscape={enforceLandscape}
      landscapeGuardVariant={landscapeGuardVariant}
      onPortraitBlockedChange={onPortraitBlockedChange}
      tourReady={tourReady}
    />
  );
}
