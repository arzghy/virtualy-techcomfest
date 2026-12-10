import type { Metadata } from "next";
import { StoreVisit } from "@/components/boutique/StoreVisit";
import "@/components/boutique/boutique.css";

export const metadata: Metadata = {
  title: "Kunjungi toko",
};

export default async function StoreSimulationPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeName: string }>;
  searchParams: Promise<{ kelola?: string | string[] }>;
}) {
  const { storeName } = await params;
  const { kelola } = await searchParams;

  return <StoreVisit slug={storeName} manage={kelola === "1"} />;
}