import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { ProfileOverview } from "@/components/profile/ProfileOverview";
import { VirtyPageWidget } from "@/components/virty/VirtyPageWidget";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil",
};

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/login?error=session");

  const metadata = user.user_metadata as Record<string, unknown>;
  const name = text(metadata.full_name) ?? text(metadata.name) ?? "Pengguna Virtualy";
  // Foto Google (avatar_url/picture), hanya bila https.
  const avatar = text(metadata.avatar_url) ?? text(metadata.picture);

  return (
    <main className="min-h-dvh bg-canvas px-5 py-10 text-ink">
      <div className="mx-auto w-full max-w-5xl space-y-10">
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

        <ProfileOverview
          user={{
            id: user.id,
            name,
            email: user.email ?? null,
            avatarUrl: avatar?.startsWith("https://") ? avatar : null,
            createdAt: user.created_at ?? null,
          }}
        />
      </div>
      <VirtyPageWidget view="profile" />
    </main>
  );
}