/** Pembungkus simulasi butik 3D tertanam untuk panggung awan dan dialog layar penuh. */
"use client";

import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import "@/components/boutique/boutique.css";

export default function EmbeddedSimulation({
  onExit,
  onReady,
  tourReady,
}: {
  onExit: () => void;
  onReady?: () => void;
  tourReady?: boolean;
}) {
  return <BoutiqueExperience embedded onExit={onExit} onReady={onReady} tourReady={tourReady} />;
}
