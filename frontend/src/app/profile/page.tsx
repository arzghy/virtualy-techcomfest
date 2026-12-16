import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LandingWordmark } from "@/components/landing/LandingHeaderControls";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileOverview } from "@/components/profile/ProfileOverview";
import { TourTriggerButton } from "@/components/tour/TourTriggerButton";
import { PROFILE_TOUR_KEY } from "@/components/tour/account-tour-steps";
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
    <main className="min-h-dvh bg-canvas-soft text-ink">
      <header className="fixed inset-x-0 top-5 z-50 px-4 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-3 rounded-full border border-white/25 bg-[#10131a]/80 px-4 py-2 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_14px_36px_rgba(0,0,0,0.22)] backdrop-blur-xl backdrop-saturate-150">
            <Link
              href="/"
              aria-label="Virtualy, kembali ke landing page"
              className="pl-1.5 font-brand text-[22px] font-bold leading-none tracking-[-0.035em] text-white transition-opacity duration-150 hover:opacity-90"
            >
              <LandingWordmark dotClassName="text-[#8fcdf3]" />
            </Link>

            <div className="flex items-center gap-2">
              <TourTriggerButton tourKey={PROFILE_TOUR_KEY} label="Panduan halaman profil" />
              <ThemeToggle className="!size-9 !rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition-colors hover:border-white/45 hover:bg-white/25 sm:!size-10" />
              <Link
                href="/dashboard"
                className="vy-btn inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[#4169e1] px-3 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-[#3558c7] active:scale-[0.97] sm:h-10 sm:px-5"
              >
                <ArrowLeft className="size-4" strokeWidth={1.7} aria-hidden="true" />
                <span className="hidden sm:inline">Kembali ke peta</span>
                <span className="sm:hidden">Peta</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-24 sm:px-6 sm:pb-28 sm:pt-28 lg:px-8 lg:pt-28">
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