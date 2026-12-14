/** Bagian 04 alur pengambilan pesanan dalam Paviliun Royal Blue dengan ilustrasi jalur & pin spasial. */
"use client";

import { useState } from "react";
import PickupPassCard from "./PickupPassCard";
import { ScrollReveal } from "./ScrollReveal";
import { WordReveal } from "./WordReveal";

const PICKUP_STEPS = [
  {
    num: "01",
    label: "Pilih produk",
    detail: "Simpan warna dan ukuran yang pas dari rak 3D ke keranjang.",
    badge: "Dalam keranjang",
    cardTitle: "Pesanan siap diproses",
  },
  {
    num: "02",
    label: "Selesaikan pembayaran",
    detail: "Transaksi langsung di web dengan pembaruan status otomatis.",
    badge: "Pembayaran terverifikasi",
    cardTitle: "Voucher sedang diterbitkan",
  },
  {
    num: "03",
    label: "Tunjukkan voucher",
    detail: "Buka kode pesanan dan QR unik untuk dipindai kasir butik.",
    badge: "Siap diambil",
    cardTitle: "Pesanan siap diambil",
  },
  {
    num: "04",
    label: "Ambil di butik",
    detail: "Terima barang langsung di toko fisik tanpa menunggu kurir.",
    badge: "Satu kali tukar",
    cardTitle: "Pesanan siap diambil",
  },
] as const;

export default function PickupSection({ dark }: { dark: boolean }) {
  const [activeIndex, setActiveIndex] = useState(2);
  const activeStep = PICKUP_STEPS[activeIndex];

  return (
    <section
      id="pickup"
      aria-labelledby="pickup-heading"
      className={`py-8 transition-colors duration-300 sm:py-12 ${
        dark ? "atelier-paper--dark text-white" : "atelier-paper text-[#1d3557]"
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-2 sm:px-4 lg:px-6">
        <div
          className={`atelier-pavilion relative overflow-hidden rounded-[28px] px-5 py-14 text-white shadow-[0_28px_70px_-24px_rgba(29,53,87,0.34)] sm:rounded-[40px] sm:px-10 sm:py-20 lg:rounded-[48px] lg:px-16 lg:py-24 ${
            dark ? "atelier-pavilion--dark" : ""
          }`}
        >
          <div aria-hidden="true" className="atelier-aurora pointer-events-none absolute -inset-12" />

          {/* Ilustrasi rute peta putus-putus & pin spasial mengambang ala footer */}
          <svg
            viewBox="0 0 280 180"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 left-1/2 hidden w-72 -translate-x-1/2 opacity-[0.12] lg:block"
          >
            <path
              d="M12 150c48-44 96-14 142-56 26-24 58-24 94-10"
              stroke="#CFEFF2"
              strokeWidth="2.2"
              strokeDasharray="6 8"
              strokeLinecap="round"
            />
            <g className="atelier-float">
              <path
                d="M236 32c-12 0-22 9.4-22 21.2C214 68.4 236 85 236 85s22-16.6 22-31.8C258 41.4 248 32 236 32Z"
                stroke="#CFEFF2"
                strokeWidth="2.2"
              />
              <circle cx="236" cy="53" r="6" fill="#CFEFF2" />
            </g>
          </svg>

          <div className="relative z-10 grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-6">
              <h2
                id="pickup-heading"
                className="text-[30px] font-bold leading-[1.24] tracking-[-0.025em] text-white sm:text-[42px] sm:leading-[1.22]"
              >
                <WordReveal lines={["Pesan online.", "Ambil langsung di toko."]} />
              </h2>

              <p className="mt-5 max-w-[538px] text-[13.5px] leading-[1.65] text-[#dceefc] sm:text-[14.5px]">
                Bayar di Virtualy, lalu tunjukkan voucher digital saat mengambil pesanan di toko.
              </p>

              <div className="relative mt-9">
                <ol className="relative grid gap-3.5 sm:gap-5">
                  {PICKUP_STEPS.map((step, index) => {
                    const isActive = activeIndex === index;
                    const isDone = index <= activeIndex;
                    return (
                      <li key={step.num} className="relative">
                        {index < PICKUP_STEPS.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-[24px] left-[27px] top-[46px] w-[2px] overflow-hidden bg-white/25 sm:-bottom-[30px]"
                          >
                            <span
                              className={`block size-full origin-top transition-transform duration-200 ${
                                dark ? "bg-[#8fcdf3]" : "bg-white"
                              } ${index < activeIndex ? "scale-y-100" : "scale-y-0"}`}
                              style={{ transitionTimingFunction: "var(--ease-out)" }}
                            />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveIndex(index)}
                          aria-pressed={isActive}
                          className={`vy-btn relative z-10 flex min-h-[48px] w-full items-start gap-4 rounded-[14px] px-2.5 py-2.5 text-left transition-colors duration-150 ${
                            isActive ? "bg-white/15 backdrop-blur-sm" : "hover:bg-white/10"
                          }`}
                        >
                          <span
                            className={`relative z-10 grid size-9 shrink-0 place-items-center rounded-full border text-[11px] font-semibold tabular-nums transition-colors duration-150 ${
                              isDone
                                ? dark
                                  ? "border-[#8fcdf3] bg-[#8fcdf3] text-[#0c172b]"
                                  : "border-white bg-white text-[#1d3557]"
                                : "border-white/30 bg-white/10 text-white"
                            }`}
                          >
                            {step.num}
                          </span>

                          <span className="min-w-0 pt-1">
                            <span className="block text-[14px] font-semibold leading-[1.4] text-white">
                              {step.label}
                            </span>
                            <span className="mt-0.5 block text-[12px] leading-[1.5] text-[#dceefc]">
                              {step.detail}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>

            <ScrollReveal delayMs={90} className="lg:col-span-6">
              <PickupPassCard
                dark={dark}
                cardTitle={activeStep.cardTitle}
                badge={activeStep.badge}
              />
            </ScrollReveal>
          </div>
        </div>
      </div>
    </section>
  );
}
