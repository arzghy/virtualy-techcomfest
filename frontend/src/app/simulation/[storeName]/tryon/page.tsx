import { redirect } from "next/navigation";
import { buildTryOnHref, firstQueryValue } from "@/components/boutique/tryon-utils";

export default async function TryOnRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ storeName: string }>;
  searchParams: Promise<{ toko?: string | string[]; wear?: string | string[]; cam?: string | string[] }>;
}) {
  const { storeName } = await params;
  const resolvedSearch = await searchParams;
  const storeId = firstQueryValue(resolvedSearch.toko);
  const wear = firstQueryValue(resolvedSearch.wear);
  const cam = firstQueryValue(resolvedSearch.cam);
  const targetMode = wear || cam ? "camera" : "photo";

  redirect(buildTryOnHref(storeName, targetMode, { storeId, wear, cam }));
}
