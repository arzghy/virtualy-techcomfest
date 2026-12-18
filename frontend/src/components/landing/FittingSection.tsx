/** Bagian 03 pengenalan Live Try-On AI berbasis unggah foto pribadi dan keamanan privasi. */
"use client";

import { FittingMirrorVector } from "./FashionVectors";
import FittingPreviewCard from "./FittingPreviewCard";
import { ScrollReveal } from "./ScrollReveal";
import { WordReveal } from "./WordReveal";

export default function FittingSection({
  dark,
  motionReduced,
}: {
  dark: boolean;
  motionReduced: boolean;
}) {
  return (
    <section
      id="fitting"
      aria-labelledby="fitting-heading"
      className={`relative overflow-hidden transition-colors duration-300 ${
        dark ? "atelier-sky--dark text-white" : "atelier-sky text-[#1d3557]"
      }`}
    >
      {/* Ornamen garis lengkung cermin & jahitan halus ala atap butik */}
      <svg
        viewBox="0 0 180 120"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute right-6 top-6 hidden w-40 opacity-35 lg:block"
      >
        <path
          d="M28 112V54a62 62 0 0 1 124 0v58"
          stroke={dark ? "#8fcdf3" : "#4169e1"}
          strokeWidth="1.5"
          strokeDasharray="5 6"
        />
        <path
          d="M52 72l26-26m-14 38l30-30"
          stroke={dark ? "#8fcdf3" : "#6fa8e8"}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1440px] px-6 py-20 sm:px-12 lg:px-24 lg:py-28">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-16">
          <ScrollReveal className="lg:col-span-6">
            <FittingPreviewCard dark={dark} motionReduced={motionReduced} />
          </ScrollReveal>

          <ScrollReveal delayMs={90} className="lg:col-span-6">
            <h2
              id="fitting-heading"
              className="text-[30px] font-bold leading-[1.24] tracking-[-0.025em] sm:text-[42px] sm:leading-[1.22]"
            >
              <WordReveal lines={["Coba di fotomu.", "Sebelum dipakai."]} />
            </h2>

            <p
              className={`mt-5 max-w-[510px] text-[13.5px] leading-[1.68] sm:text-[15px] ${
                dark ? "text-[#b8c9da]" : "text-[#485c73]"
              }`}
            >
              Unggah satu foto pribadi, lalu AI Virtualy mencocokkan koleksi pakaian UMKM ke postur tubuhmu secara otomatis, lihat hasilnya sebelum datang ke toko.
            </p>

            <div
              className={`mt-8 flex max-w-[502px] items-start gap-3.5 rounded-[16px] border p-4 shadow-[0_8px_24px_-14px_rgba(29,53,87,0.12)] sm:p-5 ${
                dark ? "border-[#8fcdf3]/15 bg-[#141b2c]" : "border-[#8fcdf3]/45 bg-white/95"
              }`}
            >
              <FittingMirrorVector
                className={`mt-0.5 size-5 shrink-0 ${dark ? "text-[#8fcdf3]" : "text-[#4169e1]"}`}
              />
              <div>
                <p className="text-[12.5px] font-semibold leading-[1.45]">
                  Foto pribadimu tetap aman.
                </p>
                <p
                  className={`mt-1 text-[11.5px] leading-[1.5] ${
                    dark ? "text-[#b8c9da]" : "text-[#485c73]"
                  }`}
                >
                  Hanya diproses untuk pencocokan pakaian dan tidak disimpan tanpa izinmu.
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-start gap-3">
              <a
                href="#teleport-toko"
                className="vy-btn hero-cta-sheen inline-flex h-[48px] items-center justify-center rounded-full bg-[#4169e1] px-7 text-[13.5px] font-semibold text-white shadow-[0_12px_26px_-8px_rgba(65,105,225,0.34)] transition-[transform,background-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#3558c7] active:scale-[0.97] sm:h-[52px] sm:text-[14px]"
              >
                Coba di simulasi toko
              </a>

              <p className={`text-[11.5px] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
                Mendukung unggah foto pribadi maupun mode kamera langsung.
              </p>
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
