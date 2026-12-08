import Link from "next/link";
import { ArrowDown, LogIn } from "lucide-react";
import { BoutiqueStudy } from "@/components/boutique-study";
import { SiteHeader } from "@/components/site-header";
import { buttonStyles } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <SiteHeader
        action={
          <Link
            href="/login"
            className="hidden rounded-sm text-sm font-semibold text-ink transition-colors duration-200 hover:text-primary sm:inline-flex"
          >
            Masuk
          </Link>
        }
      />

      <main>
        <Container className="grid gap-14 py-14 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-10 lg:py-24">
          <section className="lg:col-span-7 lg:pr-8">
            <p className="mb-8 max-w-md text-sm leading-6 text-muted sm:mb-10">
              Etalase digital untuk fesyen Indonesia, dari layar menuju toko fisik.
            </p>
            <h1 className="text-balance font-display text-[clamp(3.25rem,7vw,7rem)] font-semibold leading-[0.98] tracking-[-0.055em] text-ink">
              Busana lokal,
              <br />
              ruang baru.
            </h1>
            <p className="mt-8 max-w-xl text-pretty text-base leading-7 text-muted sm:mt-10 sm:text-lg sm:leading-8">
              Virtualy mempertemukan ketelitian sebuah butik dengan kemudahan
              teknologi. Masuk untuk menyiapkan ruang bagi karya, cerita, dan
              pelanggan Anda.
            </p>
            <div className="mt-9 flex flex-col items-start gap-4 sm:mt-12 sm:flex-row sm:items-center">
              <Link href="/login" className={buttonStyles({ size: "lg" })}>
                <LogIn className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
                Masuk ke Virtualy
              </Link>
              <Link
                href="/simulation"
                className={buttonStyles({ variant: "ghost", size: "lg" })}
              >
                Jelajahi butik 3D
                <ArrowDown className="size-4" strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <div className="mx-auto w-full max-w-lg lg:col-span-5 lg:col-start-8 lg:ml-auto">
            <BoutiqueStudy />
          </div>
        </Container>

        <section id="pratinjau" className="scroll-mt-8 border-t border-line bg-canvas-soft">
          <Container className="grid gap-8 py-16 sm:py-20 lg:grid-cols-12 lg:gap-10 lg:py-24">
            <div className="lg:col-span-4">
              <p className="text-sm font-semibold text-primary">Pratinjau Fase 1</p>
              <h2 className="mt-4 max-w-sm font-display text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">
                Sepuluh kategori. Satu butik untuk dijelajahi.
              </h2>
            </div>
            <div className="border-t border-line pt-6 lg:col-span-7 lg:col-start-6 lg:pt-0">
              <p className="max-w-2xl text-pretty text-base leading-7 text-muted">
                Fondasi berikutnya menghadirkan kaos, kemeja, jaket, celana, rok,
                dan sepatu dalam ruang butik virtual. Setiap karya berawal dari
                foto produk, lalu memperoleh warna dan motifnya di dalam ruang
                tiga dimensi.
              </p>
              <p className="mt-6 max-w-2xl text-sm leading-6 text-muted">
                Masuk ke simulasi untuk melihat ruang butik, panorama danau,
                dan sepuluh unit display. Anda juga dapat menguji ekstraksi
                warna dan motif dari foto produk.
              </p>
            </div>
          </Container>
        </section>
      </main>

      <footer className="border-t border-line">
        <Container className="flex flex-col gap-2 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Virtualy, fondasi Fase 0 dan 1</span>
          <span>Dibangun untuk fesyen Indonesia.</span>
        </Container>
      </footer>
    </div>
  );
}
