import type { Metadata } from "next";
import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import "@/components/boutique/boutique.css";

export const metadata: Metadata = {
  title: "Simulasi Toko 3D",
  description: "Jelajahi toko Virtualy, panorama danau, dan sepuluh rak koleksi fesyen dalam tiga dimensi.",
};

export default function SimulationPage() {
  return <BoutiqueExperience />;
}
