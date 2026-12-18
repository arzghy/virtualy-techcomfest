import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { RegisterForm } from "@/app/register/register-form";
import { sanitizeRedirectPath } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Daftar",
  description:
    "Buat akun Virtualy untuk menjelajahi butik lokal 3D atau membuka toko virtualmu di dashboard.",
};

type RegisterPageProps = {
  searchParams: Promise<{
    next?: string | string[];
    redirect?: string | string[];
  }>;
};

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const { next, redirect } = await searchParams;
  const rawNext = Array.isArray(next) ? next[0] : next ?? (Array.isArray(redirect) ? redirect[0] : redirect);
  const nextPath = sanitizeRedirectPath(rawNext);

  return (
    <AuthShell
      mode="register"
      nextPath={nextPath}
      heading="Buat akun Virtualy"
      subtitle="Daftar dalam hitungan detik pakai Google atau email, tanpa perlu memilih peran rumit di awal."
    >
      <RegisterForm nextPath={nextPath} />
    </AuthShell>
  );
}
