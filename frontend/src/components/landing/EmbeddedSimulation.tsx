"use client";

import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import "@/components/boutique/boutique.css";

export default function EmbeddedSimulation({
  onExit,
  onReady,
}: {
  onExit: () => void;
  onReady?: () => void;
}) {
  return <BoutiqueExperience embedded onExit={onExit} onReady={onReady} />;
}
