import type { Metadata } from "next";
import { TryOnExperience } from "@/components/boutique/TryOnExperience";
import "@/components/boutique/tryon.css";

export const metadata: Metadata = {
  title: "Try On Virtualy",
};

function formatStoreName(slug: string): string {
  const storeName = slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

  return storeName || "Toko Virtualy";
}

export default async function TryOnPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeName: string }>;
  searchParams: Promise<{ toko?: string | string[] }>;
}) {
  const { storeName } = await params;
  const { toko } = await searchParams;
  const storeId = typeof toko === "string" && toko ? toko : undefined;

return <TryOnExperience storeName={formatStoreName(storeName)} storeSlug={storeName} storeId={storeId} />;
}
