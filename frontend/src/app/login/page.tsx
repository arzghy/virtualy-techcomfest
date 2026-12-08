import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { LoginForm } from "@/app/login/login-form";
import { SiteHeader } from "@/components/site-header";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke ruang Virtualy Anda dengan akun Google.",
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
    <div className="min-h-screen">
      <SiteHeader
        action={
          <Link
            href="/"
            className="hidden items-center gap-2 rounded-sm text-sm font-semibold text-muted transition-colors duration-200 hover:text-primary sm:inline-flex"
          >
            <ArrowLeft className="size-4" strokeWidth={1.8} aria-hidden="true" />
            Beranda
          </Link>
        }
      />

      <main>
        <Container className="grid lg:min-h-[calc(100svh_-_6rem)] lg:grid-cols-12 lg:gap-0">
          <section className="flex flex-col justify-center border-b border-line py-16 sm:py-24 lg:col-span-7 lg:border-b-0 lg:border-r lg:py-20 lg:pr-16 xl:pr-24">
            <p className="mb-8 max-w-md text-sm leading-6 text-muted">
              Satu akun untuk ruang butik dan perjalanan belanja Anda.
            </p>
            <h1 className="text-balance font-display text-[clamp(3.4rem,7vw,7.6rem)] font-semibold leading-[0.96] tracking-[-0.055em]">
              Kembali ke
              <br />
              ruang Anda.
            </h1>
            <p className="mt-8 max-w-lg text-pretty text-base leading-7 text-muted sm:mt-10">
              Masuk untuk melanjutkan ke Virtualy. Autentikasi yang tenang,
              sederhana, dan siap menjadi pintu menuju pengalaman butik berikutnya.
            </p>
          </section>

          <section className="flex items-center py-14 sm:py-20 lg:col-span-5 lg:py-20 lg:pl-14 xl:pl-20">
            <div className="w-full border-y border-line bg-panel px-6 py-10 sm:px-10 sm:py-12 lg:-mr-12 lg:px-10 xl:px-12">
              <div className="mb-10 border-b border-navy pb-6 dark:border-cornflower">
                <h2 className="font-display text-2xl font-semibold tracking-[-0.025em] text-navy dark:text-white">
                  Selamat datang kembali
                </h2>
                <p className="mt-3 text-sm leading-6 text-navy dark:text-ice">
                  Gunakan Google untuk masuk dengan aman dan melanjutkan sesi Anda.
                </p>
              </div>
              <LoginForm initialError={initialError} />
            </div>
          </section>
        </Container>
      </main>
    </div>
  );
}
