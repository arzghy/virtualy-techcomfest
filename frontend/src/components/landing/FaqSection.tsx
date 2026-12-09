"use client";

import { useState } from "react";

type FaqItem = {
  question: string;
  answer: string;
};

const faqs: FaqItem[] = [
  {
    question: "Virtualy itu untuk siapa?",
    answer:
      "Untuk pembeli yang ingin menjelajahi butik fesyen lokal secara 3D dan mencoba pakaian sebelum datang ke toko, sekaligus untuk pemilik UMKM fesyen yang ingin menampilkan koleksinya dalam ruang virtual tanpa ribet.",
  },
  {
    question: "Apakah pemilik UMKM harus membuat model 3D sendiri?",
    answer:
      "Tidak perlu. Pemilik toko cukup mengunggah foto produk pakaian biasa, lalu sistem otomatis mengekstrak warna dan motif kain ke dalam 10 template busana 3D dan memajangnya langsung di rak butik virtual.",
  },
  {
    question: "Bagaimana cara kerja Fitting Room AR, apakah video direkam?",
    answer:
      "Pelacakan tubuh di Fitting Room AR berjalan sepenuhnya lokal di browser perangkatmu tanpa mengirim atau merekam video kamera ke server. Jika tidak ingin menyalakan kamera, tersedia juga opsi unggah foto.",
  },
  {
    question: "Bagaimana pembayaran dan penukaran barang di toko fisik?",
    answer:
      "Pembayaran diproses langsung di web lewat Midtrans dengan pembaruan status otomatis. Setelah lunas, kamu langsung menerima voucher dan kode QR unik yang bisa ditukarkan satu kali saat mengambil barang di butik fisik.",
  },
  {
    question: "Apa saja yang bisa dibantu oleh Virty?",
    answer:
      "Lewat ketikan atau suara, Virty dapat mencarikan produk berdasarkan warna, kategori, harga, hingga lokasi toko terdekat di peta. Khusus bagi pemilik toko yang login, Virty juga membantu menambah produk serta memperbarui harga dan stok.",
  },
];

export default function FaqSection({ dark }: { dark: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [waveCount, setWaveCount] = useState(0);

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className={`border-t px-6 pb-16 pt-28 transition-colors duration-700 md:px-12 lg:px-16 lg:pb-20 lg:pt-36 ${
        dark ? "border-white/10 text-white" : "border-navy/10 text-navy"
      }`}
    >
      <div className="mx-auto grid max-w-6xl items-start gap-14 lg:grid-cols-12 lg:gap-10">
        {/* Left intro + mini Virty */}
        <div className="lg:col-span-4">
          <p
            className={`text-[11px] font-bold uppercase tracking-[0.2em] ${
              dark ? "text-sky" : "text-primary"
            }`}
          >
            Sebelum melangkah
          </p>
          <h2
            id="faq-title"
            className="mt-5 font-display text-4xl font-bold leading-[1.1] tracking-[-0.025em] sm:text-[2.75rem]"
          >
            Mungkin kamu
            <br />
            juga penasaran.
          </h2>
          <p
            className={`mt-5 max-w-[16rem] text-sm leading-7 ${
              dark ? "text-white/60" : "text-navy/60"
            }`}
          >
            Kenalan sedikit lebih dekat dengan Virtualy.
          </p>

          <button
            type="button"
            onClick={() => setWaveCount((n) => n + 1)}
            aria-label="Sapa Virty"
            className="mt-9 block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower"
          >
            <div className="relative aspect-[1851/1919] w-24">
              <img
                src="/images/landing/vivi-base.webp"
                alt="Virty, maskot Virtualy"
                draggable={false}
                className="absolute inset-0 h-full w-full select-none"
              />
              <img
                key={waveCount}
                src="/images/landing/vivi-wing.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className={`vivi-wing absolute inset-0 h-full w-full select-none ${
                  waveCount > 0 ? "vivi-wave" : ""
                }`}
              />
            </div>
          </button>
        </div>

        {/* Right clean hairline accordion */}
        <div
          className={`border-y divide-y lg:col-span-7 lg:col-start-6 ${
            dark
              ? "border-white/10 divide-white/10"
              : "border-navy/10 divide-navy/10"
          }`}
        >
          {faqs.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            return (
              <div key={item.question}>
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-6 py-7 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower"
                  >
                    <span className="text-[15px] font-semibold leading-snug tracking-[-0.01em] sm:text-base">
                      {item.question}
                    </span>
                    <svg
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                      className={`size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
                        dark ? "text-sky" : "text-primary"
                      } ${isOpen ? "rotate-45" : ""}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    >
                      <path d="M8 2.5v11M2.5 8h11" />
                    </svg>
                  </button>
                </h3>
                <div
                  id={panelId}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
                    isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p
                      className={`max-w-2xl pb-7 pr-8 text-sm leading-7 sm:text-[15px] ${
                        dark ? "text-white/65" : "text-navy/65"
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
      </div>
    </section>
  );
}
