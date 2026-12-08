import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Check, ShieldCheck } from "lucide-react";
import { SignOutButton } from "@/app/dashboard/sign-out-button";
import { SiteHeader } from "@/components/site-header";
import { Container } from "@/components/ui/container";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Status akun",
};

export default async function DashboardPage() {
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

  return (
    <div className="min-h-screen">
      <SiteHeader />
      <main>
        <Container className="grid gap-12 py-16 sm:py-24 lg:grid-cols-12 lg:gap-10">
          <section className="lg:col-span-7">
            <div className="mb-8 inline-flex items-center gap-2 border border-line px-3 py-2 text-xs font-semibold text-primary">
              <ShieldCheck className="size-4" strokeWidth={1.8} aria-hidden="true" />
              Sesi terverifikasi
            </div>
            <h1 className="text-balance font-display text-[clamp(3rem,6vw,6.5rem)] font-semibold leading-[1] tracking-[-0.05em]">
              Anda sudah
              <br />
              terhubung.
            </h1>
            <p className="mt-8 max-w-xl text-pretty text-base leading-7 text-muted">
              Autentikasi Supabase aktif dan sesi Anda dilindungi. Halaman ini
              hanya memeriksa fondasi Fase 0; peta spasial dan pengelolaan toko
              akan hadir pada Fase 2.
            </p>
          </section>

          <aside className="border-t border-line pt-8 lg:col-span-4 lg:col-start-9 lg:pt-10">
            <p className="text-sm text-muted">Masuk sebagai</p>
            <h2 className="mt-3 break-words font-display text-3xl font-semibold tracking-[-0.03em]">
              {fullName}
            </h2>
            <p className="mt-3 break-words text-sm leading-6 text-muted">
              {user.email ?? "Email tidak tersedia"}
            </p>

            <dl className="mt-10 border-y border-line">
              <div className="flex items-center justify-between gap-5 py-5">
                <dt className="text-sm text-muted">Status autentikasi</dt>
                <dd className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <Check className="size-4 text-primary" strokeWidth={2} aria-hidden="true" />
                  Aktif
                </dd>
              </div>
              <div className="flex items-center justify-between gap-5 border-t border-line py-5">
                <dt className="text-sm text-muted">Penyedia</dt>
                <dd className="text-sm font-semibold capitalize text-ink">
                  {user.app_metadata.provider ?? "Supabase"}
                </dd>
              </div>
            </dl>

            <div className="mt-8">
              <SignOutButton />
            </div>
          </aside>
        </Container>
      </main>
    </div>
  );
}
