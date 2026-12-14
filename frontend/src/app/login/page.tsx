import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/app/login/login-form";
import { sanitizeRedirectPath } from "@/lib/auth-redirect";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke ruang Virtualy Anda dengan email, password, atau akun Google.",
};

const loginErrors: Record<string, string> = {
  callback:
    "Sesi belum dapat dibuat. Silakan coba masuk kembali atau gunakan akun Google.",
  cancelled:
    "Proses masuk dengan Google dibatalkan. Kamu bisa mencoba lagi kapan saja.",
  config:
    "Autentikasi belum dikonfigurasi. Isi variabel publik Supabase di frontend/.env.local.",
  session:
    "Sesi Anda sudah berakhir atau belum aktif. Masuk kembali untuk melanjutkan.",
};

type LoginPageProps = {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
    redirect?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error, next, redirect } = await searchParams;
  const errorCode = Array.isArray(error) ? error[0] : error;
  const rawNext = Array.isArray(next) ? next[0] : next ?? (Array.isArray(redirect) ? redirect[0] : redirect);
  const initialError = errorCode ? loginErrors[errorCode] : undefined;
  const nextPath = sanitizeRedirectPath(rawNext);

  return (
    <AuthShell
      mode="login"
      nextPath={nextPath}
      heading="Masuk ke Virtualy"
      subtitle="Lanjutkan dengan Google atau masukkan email dan password akun Virtualy Anda."
    >
      <LoginForm initialError={initialError} nextPath={nextPath} />
    </AuthShell>
  );
}
