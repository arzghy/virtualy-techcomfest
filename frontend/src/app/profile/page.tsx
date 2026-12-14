import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { SalesAnalytics } from "@/components/dashboard/SalesAnalytics";
import { VirtyPageWidget } from "@/components/virty/VirtyPageWidget";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil",
};

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/login?error=session");

  const metadata = user.user_metadata as Record<string, unknown>;
  const name =
    typeof metadata.full_name === "string"
      ? metadata.full_name
      : typeof metadata.name === "string"
        ? metadata.name
        : "Pengguna Virtualy";

  return (
    <main className="min-h-dvh bg-canvas px-5 py-10 text-ink">
      <div className="mx-auto w-full max-w-5xl space-y-8">
        <div className="flex items-center justify-between gap-4">
          <Logo wordmark className="text-xl" />
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-4" strokeWidth={1.6} aria-hidden="true" />
            Kembali ke peta
          </Link>
        </div>

        <section className="max-w-xl rounded-xl border border-line bg-surface p-6">
          <h1 className="text-lg font-semibold">Profil</h1>
          <dl className="mt-4 space-y-3 text-sm">
            <div className="flex items-baseline justify-between gap-6 border-b border-line pb-3">
              <dt className="text-muted">Nama</dt>
              <dd className="truncate font-medium">{name}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-6">
              <dt className="text-muted">Email</dt>
              <dd className="truncate font-medium">{user.email ?? "Email tidak tersedia"}</dd>
            </div>
          </dl>
        </section>

        <SalesAnalytics userId={user.id} />
      </div>
      <VirtyPageWidget view="profile" />
    </main>
  );
}