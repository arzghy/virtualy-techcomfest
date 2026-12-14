"use client";

import { useState } from "react";
import { ScrollReveal } from "./ScrollReveal";
import { WordReveal } from "./WordReveal";

type FaqItem = {
  question: string;
  answer: string;
};

const FAQS: FaqItem[] = [
  {
    question: "Apakah pemilik toko perlu membuat model 3D?",
    answer:
      "Tidak. Unggah foto produk biasa untuk menerapkan warna dan motif ke template 3D Virtualy.",
  },
  {
    question: "Apakah video kamera disimpan?",
    answer:
      "Tidak. Pelacakan fitting berjalan lokal di browser. Kamu juga bisa memilih unggah foto.",
  },
  {
    question: "Bagaimana cara mengambil pesanan?",
    answer:
      "Setelah pembayaran, tunjukkan voucher digital atau kode QR satu kali di toko saat mengambil barang.",
  },
  {
    question: "Apa saja yang bisa dibantu oleh Virty?",
    answer:
      "Pembeli dapat mencari produk dan toko terdekat lewat teks atau suara. Pemilik toko yang masuk ke akunnya dapat menambah produk serta memperbarui harga dan stok.",
  },
];

export default function FaqSection({ dark }: { dark: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`bg-transparent transition-colors duration-300 ${
        dark ? "text-white" : "text-[#1d3557]"
      }`}
    >
      <div className="mx-auto max-w-[1440px] px-6 pb-20 pt-12 sm:px-12 lg:px-24 lg:pb-24 lg:pt-16">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <h2
              id="faq-title"
              className="text-[30px] font-bold leading-[1.24] tracking-[-0.025em] sm:text-[38px] sm:leading-[1.24]"
            >
              <WordReveal lines={["Sebelum mulai."]} />
            </h2>

            <p
              className={`mt-4 max-w-[430px] text-[12.5px] leading-[1.65] sm:text-[13.5px] ${
                dark ? "text-[#b8c9da]" : "text-[#485c73]"
              }`}
            >
              Jawaban singkat untuk pengalaman yang terasa baru.
            </p>

            <div className="mt-8 flex justify-start">
              <div
                className={`relative grid place-items-center rounded-t-[999px] rounded-b-[20px] border px-6 pb-3 pt-6 ${
                  dark
                    ? "border-[#8fcdf3]/20 bg-[#131d32]/85"
                    : "border-[#8fcdf3]/55 bg-white/85 shadow-[0_14px_34px_-18px_rgba(29,53,87,0.14)]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-2 rounded-t-[999px] rounded-b-[14px] border border-dashed ${
                    dark ? "border-[#8fcdf3]/20" : "border-[#6fa8e8]/35"
                  }`}
                />
                <span
                  role="img"
                  aria-label="Virty sedang menyimak pertanyaan"
                  className={`relative z-10 block aspect-square w-36 select-none transition-transform duration-300 sm:w-44 ${
                    openIndex !== null ? "-rotate-2" : "rotate-0"
                  } drop-shadow-[0_12px_24px_rgba(29,53,87,0.14)]`}
                  style={{
                    backgroundImage: 'url("/images/virty/sapaan.webp")',
                    backgroundPosition: "0% 0%",
                    backgroundSize: "400% 100%",
                    backgroundRepeat: "no-repeat",
                    transitionTimingFunction: "var(--ease-out)",
                  }}
                />
              </div>
            </div>
          </div>

          <ScrollReveal delayMs={70} className="grid gap-3.5 md:block md:gap-0 lg:col-span-7">
            <div
              className={`grid gap-3.5 md:gap-0 md:divide-y md:border-y ${
                dark
                  ? "md:divide-white/10 md:border-white/10"
                  : "md:divide-[#d7e6ec] md:border-[#d7e6ec]"
              }`}
            >
              {FAQS.map((item, idx) => {
                const isOpen = openIndex === idx;
                const panelId = `faq-panel-${idx}`;
                return (
                  <div
                    key={item.question}
                    className={`rounded-[16px] border px-4 py-1 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:py-0 ${
                      dark
                        ? "border-white/10 bg-[#14171f]"
                        : "border-[#d7e6ec] bg-white"
                    }`}
                  >
                    <h3>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenIndex(isOpen ? null : idx)}
                        className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower md:py-6"
                      >
                        <span className="text-[14px] font-semibold leading-snug tracking-[-0.01em] sm:text-[16px]">
                          {item.question}
                        </span>

                        <span
                          aria-hidden="true"
                          className={`grid size-7 shrink-0 place-items-center rounded-full text-[15px] font-medium transition-transform duration-200 ${
                            dark
                              ? "bg-[#222733] text-[#8fcdf3]"
                              : "bg-[#8fcdf3]/35 text-[#1d3557]"
                          } ${isOpen ? "rotate-45" : ""}`}
                          style={{ transitionTimingFunction: "var(--ease-out)" }}
                        >
                          +
                        </span>
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ${
                        isOpen
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      }`}
                      style={{ transitionTimingFunction: "var(--ease-out)" }}
                    >
                      <div className="overflow-hidden">
                        <p
                          className={`max-w-[640px] pb-5 pr-8 text-[12px] leading-[1.65] sm:pb-6 sm:text-[13px] ${
                            dark ? "text-[#b8c9da]" : "text-[#485c73]"
                          }`}
                        >
                          {item.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
