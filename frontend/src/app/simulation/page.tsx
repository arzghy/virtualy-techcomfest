import type { Metadata } from "next";
import { BoutiqueExperience } from "@/components/boutique/BoutiqueExperience";
import { StoreVisit } from "@/components/boutique/StoreVisit";
import "@/components/boutique/boutique.css";

export const metadata: Metadata = {
  title: "Simulasi Butik 3D",
  description: "Jelajahi butik Virtualy, panorama danau, dan sepuluh rak koleksi fesyen dalam tiga dimensi.",
};

export default async function SimulationPage({
  searchParams,
}: {
  searchParams: Promise<{ toko?: string | string[]; kelola?: string | string[] }>;
}) {
  const { toko, kelola } = await searchParams;
  if (typeof toko === "string" && toko) {
    return <StoreVisit storeId={toko} manage={kelola === "1"} />;
  }
  return <BoutiqueExperience />;
}
