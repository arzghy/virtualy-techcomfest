import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/app/login/login-form";
import { LoginHero2D } from "@/app/login/login-hero-2d";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke ruang Virtualy Anda dengan username, password, atau akun Google.",
};

const loginErrors: Record<string, string> = {
  callback:
    "Sesi belum dapat dibuat. Minta tautan masuk baru dengan mencoba kembali.",
  config:
    "Autentikasi belum dikonfigurasi. Isi variabel publik Supabase di frontend/.env.local.",
  session:
    "Sesi tidak dapat diverifikasi. Masuk kembali untuk membuka halaman Anda.",
};

type LoginPageProps = {
  searchParams: Promise<{ error?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;
  const errorCode = Array.isArray(error) ? error[0] : error;
  const initialError = errorCode ? loginErrors[errorCode] : undefined;

  return (
    <main className="grid min-h-[100dvh] lg:grid-cols-12">
      {/* Left section: 2D Hero boutique + interactive Virty mascot */}
      <div className="lg:col-span-7">
        <LoginHero2D />
      </div>

      {/* Right section: Clean auth form (no navbar) */}
      <section
        aria-labelledby="login-heading"
        className="relative flex flex-col justify-between border-t border-line bg-canvas px-6 pb-8 pt-16 sm:px-10 sm:pb-10 sm:pt-20 lg:col-span-5 lg:border-l lg:border-t-0 lg:px-14 lg:py-12"
      >
        <div className="absolute right-6 top-6 sm:right-10 sm:top-8 lg:right-12 lg:top-10">
          <ThemeToggle />
        </div>

        <div className="mx-auto my-auto w-full max-w-[390px] py-6">
          <h2
            id="login-heading"
            className="font-display text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-[2.15rem]"
          >
            Masuk ke Virtualy
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Gunakan username akun Anda atau lanjutkan langsung dengan Google.
          </p>

          <div className="mt-8">
            <LoginForm initialError={initialError} />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[390px] items-center justify-between gap-4 border-t border-line pt-6 text-xs text-muted">
          <Link href="/" className="font-medium underline-offset-4 hover:text-ink hover:underline">
            Kembali ke beranda
          </Link>
          <Link href="/simulation" className="font-medium text-primary underline-offset-4 hover:underline">
            Coba butik 3D
          </Link>
        </div>
      </section>
    </main>
  );
}
