import type { Metadata } from "next";
import { TryOnExperience } from "@/components/boutique/TryOnExperience";
import { firstQueryValue, formatStoreTitle } from "@/components/boutique/tryon-utils";
import "@/components/boutique/tryon.css";

export const metadata: Metadata = {
  title: "Cermin Kamera Try-On",
  description: "Pratinjau cermin langsung dari kamera perangkat Anda untuk mencoba koleksi pakaian Virtualy.",
};

export default async function CameraTryOnPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeName: string }>;
  searchParams: Promise<{ toko?: string | string[] }>;
}) {
  const { storeName } = await params;
  const resolvedSearch = await searchParams;
  const storeId = firstQueryValue(resolvedSearch.toko);

  return (
    <TryOnExperience
      mode="camera"
      storeName={formatStoreTitle(storeName)}
      storeSlug={storeName}
      storeId={storeId}
    />
  );
}
