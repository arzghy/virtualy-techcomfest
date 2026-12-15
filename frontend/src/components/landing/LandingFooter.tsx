/** Footer ilustratif Royal Blue bernuansa splash screen dengan panorama butik lokal dan wordmark monumental. */
import Link from "next/link";
import { FooterBoutiqueScene } from "./FooterBoutiqueScene";
import { LandingWordmark } from "./LandingHeaderControls";
import "./landing-footer.css";

export default function LandingFooter({
  dark,
  isLoggedIn = false,
}: {
  dark: boolean;
  isLoggedIn?: boolean;
}) {
  return (
    <footer
      id="landing-footer"
      className={`relative pt-3 transition-colors duration-300 sm:pt-5 ${
        dark ? "bg-[#0b0d11] text-white" : "bg-[#f1ece1] text-[#1d3557]"
      }`}
    >
      <div
        className={`footer-pavilion relative mx-2 overflow-hidden rounded-t-[28px] text-white sm:mx-4 sm:rounded-t-[40px] lg:mx-6 lg:rounded-t-[48px] ${
          dark ? "footer-pavilion--dark" : ""
        }`}
      >
        <div aria-hidden="true" className="footer-aurora pointer-events-none absolute -inset-12" />
        <div
          aria-hidden="true"
          className="footer-silk-sweep pointer-events-none absolute -inset-x-1/3 -inset-y-24"
        />

        {/* Bagian atas editorial: ajakan butik, CTA splash style, dan kolom navigasi */}
        <div className="relative z-10 mx-auto max-w-[1440px] px-6 pt-12 sm:px-12 sm:pt-16 lg:px-20 lg:pt-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-7">
              <svg
                viewBox="0 0 88 46"
                fill="none"
                stroke="#8FCDF3"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="mb-5 h-8 w-16"
              >
                <path
                  d="M44 6c0-2.8 2.4-4.5 4.8-4.5 2.3 0 4.2 1.7 4.2 3.8 0 2.1-1.7 3.2-4.2 4.3L44 12"
                  className="footer-hanger-trace"
                />
                <path
                  d="M44 12 10 30c-3 1.6-2.2 5 1.2 5h65.6c3.4 0 4.2-3.4 1.2-5L44 12Z"
                  className="footer-hanger-trace"
                />
                <path d="M22 42h44" strokeOpacity="0.45" />
              </svg>

              <h2 className="max-w-[680px] text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-white sm:text-[44px] lg:text-[50px]">
                Temukan brand lokal
                <br />
                yang terasa dekat.
              </h2>

              <p className="mt-4 max-w-[44ch] text-[14px] leading-[1.6] text-[#dceefc] sm:text-[15.5px]">
                Mulai dari toko virtual. Lanjutkan dengan pengalaman di butik.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center sm:gap-3.5">
                <a
                  href="#teleport-toko"
                  className="vy-btn hero-cta-sheen inline-flex h-[50px] w-full items-center justify-center rounded-full bg-white px-7 text-[13.5px] font-semibold text-[#1d3557] shadow-[0_12px_28px_-8px_rgba(14,28,68,0.42)] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#cfeff2] active:scale-[0.97] sm:h-[52px] sm:w-auto sm:min-w-[216px] sm:text-[14px]"
                >
                  Jelajahi toko sekitar
                </a>

                <Link
                  href={isLoggedIn ? "/dashboard" : "/login?next=/dashboard"}
                  className="vy-btn inline-flex h-[50px] w-full items-center justify-center rounded-full border border-white/35 bg-white/10 px-7 text-[13.5px] font-semibold text-white backdrop-blur-md transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-[#8fcdf3] hover:bg-white/20 active:scale-[0.97] sm:h-[52px] sm:w-auto sm:min-w-[216px] sm:text-[14px]"
                >
                  {isLoggedIn ? "Kelola toko di Dashboard" : "Bawa toko ke Virtualy"}
                </Link>
              </div>
            </div>

            <nav
              aria-label="Navigasi footer"
              className="grid grid-cols-2 gap-8 sm:gap-14 lg:col-span-5 lg:justify-self-end"
            >
              <div className="grid content-start gap-3">
                <strong className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8fcdf3]">
                  Jelajahi
                </strong>
                <a href="#journey" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                  Alur
                </a>
                <a href="#for-shops" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                  Etalase
                </a>
                <a href="#fitting" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                  Fitting room
                </a>
                <Link href="/simulation" className="vy-link-arrow inline-flex items-center gap-1 text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white">
                  <span>Simulasi 3D</span>
                  <span className="vy-arrow" aria-hidden="true">↗</span>
                </Link>
              </div>

              <div className="grid content-start gap-3">
                <strong className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8fcdf3]">
                  Bantuan
                </strong>
                <a href="#virty" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                  Tentang Virty
                </a>
                <a href="#faq" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                  Pertanyaan umum
                </a>
                <Link href="/dashboard" className="vy-link-arrow inline-flex items-center gap-1 text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white">
                  <span>Peta Toko</span>
                  <span className="vy-arrow" aria-hidden="true">↗</span>
                </Link>
                {isLoggedIn ? (
                  <Link href="/profile" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                    Profil Saya
                  </Link>
                ) : (
                  <>
                    <Link href="/login" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                      Masuk
                    </Link>
                    <Link href="/register" className="text-[13px] font-medium text-white/90 transition-colors duration-150 hover:text-white hover:underline">
                      Daftar Akun
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        </div>

        {/* Bagian tengah: panorama ilustrasi deretan butik lokal & Virty */}
        <div className="relative z-10 mt-6 sm:mt-8">
          <FooterBoutiqueScene dark={dark} />
        </div>

        {/* Bagian bawah: wordmark monumental ala splash screen & baris legal */}
        <div
          className={`relative z-10 px-6 pb-[max(5.5rem,calc(4.5rem+env(safe-area-inset-bottom)))] pt-6 sm:px-12 sm:pb-8 lg:px-20 ${
            dark ? "bg-[#0c172b]" : "bg-[#2e52c2]"
          }`}
        >
          <div className="mx-auto max-w-[1440px]">
            <div className="text-center">
              <a
                href="#toko"
                aria-label="Virtualy, kembali ke awal"
                className="inline-block font-brand text-[clamp(3.75rem,13.5vw,10.5rem)] font-bold leading-[0.88] tracking-[-0.04em] text-white transition-opacity duration-150 hover:opacity-95"
              >
                <LandingWordmark dotClassName="text-[#8fcdf3]" />
              </a>
            </div>

            <div className="mt-7 flex flex-col justify-between gap-3 border-t border-white/15 pt-5 pr-0 text-[11.5px] text-[#dceefc] sm:flex-row sm:items-center sm:pr-28">
              <span>© 2026 Virtualy · Mendukung UMKM fashion lokal</span>
              <a
                href="#toko"
                className="group inline-flex w-fit items-center gap-1.5 font-medium text-white/90 transition-colors duration-150 hover:text-white"
              >
                <span>Kembali ke atas</span>
                <span
                  aria-hidden="true"
                  className="transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-0.5"
                >
                  ↑
                </span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
