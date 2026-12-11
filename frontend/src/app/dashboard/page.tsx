import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/dashboard/DashboardApp";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Peta toko",
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ toko?: string | string[]; ulas?: string | string[] }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/login?error=session");

  const metadata = user.user_metadata as Record<string, unknown>;
  const fullName =
    typeof metadata.full_name === "string"
      ? metadata.full_name
      : typeof metadata.name === "string"
        ? metadata.name
        : "Pengguna Virtualy";

  const { toko, ulas } = await searchParams;
  const focusStoreId = typeof toko === "string" ? toko : undefined;

  return (
    <DashboardApp
      user={{ id: user.id, name: fullName, email: user.email ?? null }}
      focusStoreId={focusStoreId}
      openReview={ulas === "1"}
    />
  );
}
