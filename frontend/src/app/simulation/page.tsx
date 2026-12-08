import type { Metadata } from "next";
import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import "@/components/boutique/boutique.css";

export const metadata: Metadata = {
  title: "Simulasi Butik 3D",
  description: "Jelajahi butik Virtualy, panorama danau, dan sepuluh rak koleksi fesyen dalam tiga dimensi.",
};

export default function SimulationPage() {
  return <BoutiqueExperience />;
}
