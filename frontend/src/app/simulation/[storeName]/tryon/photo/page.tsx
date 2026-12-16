import type { Metadata } from "next";
import { TryOnExperience } from "@/components/boutique/TryOnExperience";
import { firstQueryValue, formatStoreTitle } from "@/components/boutique/tryon-utils";
import "@/components/boutique/tryon.css";

export const metadata: Metadata = {
  title: "Ruang Coba Foto",
  description: "Unggah foto seluruh badan dan padu padankan koleksi pakaian toko di Virtualy.",
};

export default async function PhotoTryOnPage({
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
      mode="photo"
      storeName={formatStoreTitle(storeName)}
      storeSlug={storeName}
      storeId={storeId}
    />
  );
}
