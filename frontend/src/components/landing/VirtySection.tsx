/** Bagian 05 perkenalan asisten Virty AI beserta ringkasan peran untuk pembeli dan pemilik toko. */
"use client";

import { ScrollReveal } from "./ScrollReveal";
import VirtyConversationCard from "./VirtyConversationCard";
import { WordReveal } from "./WordReveal";

export default function VirtySection({ dark }: { dark: boolean }) {
  return (
    <section
      id="virty"
      aria-labelledby="virty-heading"
      className={`relative overflow-hidden transition-colors duration-300 ${
        dark ? "atelier-sky--dark text-white" : "atelier-sky text-[#1d3557]"
      }`}
    >
      {/* Siluet awan langit tenang di kanan atas menuju gerbang awan */}
      <svg
        viewBox="0 0 260 96"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute right-10 top-6 hidden w-56 opacity-45 lg:block"
      >
        <path
          d="M24 72h126a18 18 0 0 0-12-30 24 24 0 0 0-46-6 20 20 0 0 0-34 8 16 16 0 0 0-34 28Z"
          fill={dark ? "#1b2c4b" : "#ffffff"}
        />
        <path
          d="M150 48h88a12 12 0 0 0-8-20 16 16 0 0 0-31-4 14 14 0 0 0-24 5 11 11 0 0 0-25 19Z"
          fill={dark ? "#1b2c4b" : "#ffffff"}
          fillOpacity="0.8"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1440px] px-6 pb-14 pt-20 sm:px-12 lg:px-24 lg:pb-20 lg:pt-24">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <h2
              id="virty-heading"
              className="text-[29px] font-bold leading-[1.26] tracking-[-0.025em] sm:text-[42px] sm:leading-[1.22]"
            >
              <WordReveal lines={["Tanya Virty.", "Temukan yang kamu cari."]} />
            </h2>

            <p
              className={`mt-5 max-w-[492px] text-[13.5px] leading-[1.65] sm:text-[14.5px] ${
                dark ? "text-[#b8c9da]" : "text-[#39506a]"
              }`}
            >
              Cari produk dan toko berdasarkan gaya, warna, ukuran, dan lokasi. Pemilik toko
              terverifikasi dapat mengelola produk lewat percakapan.
            </p>

            <div className={`mt-8 border-t pt-5 ${dark ? "border-white/10" : "border-[#6fa8e8]/35"}`}>
              <p className="text-[12.5px] font-semibold">Untuk pembeli</p>
              <p className={`mt-1.5 text-[11.5px] leading-[1.55] ${dark ? "text-[#b8c9da]" : "text-[#39506a]"}`}>
                Cari produk dan toko lewat ketikan atau suara sesuai gaya, warna, ukuran, dan lokasi.
              </p>
            </div>

            <div className={`mt-5 border-t pt-5 ${dark ? "border-white/10" : "border-[#6fa8e8]/35"}`}>
              <p className="text-[12.5px] font-semibold">Untuk pemilik toko</p>
              <p className={`mt-1.5 text-[11.5px] leading-[1.55] ${dark ? "text-[#b8c9da]" : "text-[#39506a]"}`}>
                Tambah produk, ubah harga, perbarui stok setelah masuk sebagai pemilik toko.
              </p>
            </div>
          </div>

          <ScrollReveal delayMs={90} className="lg:col-span-7">
            <VirtyConversationCard dark={dark} />
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
