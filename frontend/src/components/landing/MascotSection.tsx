"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const greetings = [
  "Setiap gaya dimulai dari satu langkah.",
  "Halo! Mau lihat koleksi terbaru?",
  "Psst, ada voucher di butik terdekat.",
  "Yuk, coba outfit-nya langsung pakai AR!",
];

function Arrow() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 11.5l7-7M5.5 4.5h6v6" />
    </svg>
  );
}

export default function MascotSection({ dark }: { dark: boolean }) {
  // Virty stands still. Each click: the wing waves goodbye, the eyes turn into a smile, the greeting changes.
  const [taps, setTaps] = useState(0);
  const [happy, setHappy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const greet = () => {
    setTaps((n) => n + 1);
    setHappy(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setHappy(false), 2200);
  };
  const greeting = greetings[taps % greetings.length];

  return (
    <section
      aria-labelledby="mascot-title"
      className={`relative overflow-hidden px-6 py-24 transition-colors duration-700 md:px-12 lg:px-16 lg:py-28 ${
        dark ? "bg-night text-white" : "bg-[#f8fcfd] text-navy"
      }`}
    >
      <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-2 lg:gap-24">
        {/* stage */}
        <div className="mx-auto flex w-full max-w-[30rem] flex-col items-center">
          <div
            aria-live="polite"
            className={`relative mb-6 rounded-2xl px-6 py-4 text-center text-[0.95rem] font-medium shadow-[0_6px_0_rgba(29,53,87,0.06),0_14px_30px_rgba(29,53,87,0.08)] ring-1 transition-colors duration-700 ${
              dark ? "bg-navy text-white ring-white/10" : "bg-white text-navy ring-navy/5"
            }`}
          >
            {greeting}
            <span
              aria-hidden="true"
              className={`absolute -bottom-2 left-1/2 size-4 -translate-x-1/2 rotate-45 rounded-[3px] transition-colors duration-700 ${dark ? "bg-navy" : "bg-white"}`}
            />
          </div>

          <div className="relative aspect-square w-full">
            <div
              aria-hidden="true"
              className={`absolute inset-0 rounded-full transition-colors duration-700 ${
                dark ? "bg-navy/60 ring-1 ring-white/10" : "bg-ice/70 ring-1 ring-sky/60"
              }`}
            />
            <div
              aria-hidden="true"
              className={`absolute inset-[9%] rounded-full border border-dashed ${dark ? "border-white/15" : "border-cornflower/35"}`}
            />
            {/* orbit dots */}
            <span aria-hidden="true" className="absolute right-[9%] top-[17%] size-3.5 rounded-full bg-primary" />
            <span aria-hidden="true" className="absolute left-[-1.5%] top-[47%] size-6 rounded-full bg-sky ring-4 ring-sky/30" />
            <span aria-hidden="true" className="absolute bottom-[10%] right-[15%] size-5 rounded-full bg-cornflower ring-4 ring-cornflower/25" />

            <button
              type="button"
              onClick={greet}
              aria-label="Sapa Virty"
              className="absolute inset-[8%] cursor-pointer rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower"
            >
              {/* three same-size layers: body, waving wing (pivots at the shoulder), smiling eyes */}
              <div className="relative mx-auto aspect-[1851/1919] h-full">
                <img
                  src="/images/landing/vivi-base.webp"
                  alt="Virty, maskot burung beo biru virtualy"
                  className="absolute inset-0 h-full w-full select-none"
                  draggable={false}
                />
                <img
                  key={taps}
                  src="/images/landing/vivi-wing.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className={`vivi-wing absolute inset-0 h-full w-full select-none ${taps > 0 ? "vivi-wave" : ""}`}
                />
                <img
                  src="/images/landing/vivi-smile.webp"
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  className={`absolute inset-0 h-full w-full select-none transition-opacity duration-150 ${happy ? "opacity-100" : "opacity-0"}`}
                />
              </div>
            </button>
          </div>

          <p className={`mt-6 flex items-center gap-2 text-sm ${dark ? "text-white/60" : "text-navy/60"}`}>
            Klik Virty untuk menyapa <Arrow />
          </p>
        </div>

        {/* copy */}
        <div>
          <p className={`text-xs font-bold uppercase tracking-[0.22em] ${dark ? "text-sky" : "text-primary"}`}>
            Teman kecil, untuk gaya besar
          </p>
          <h2 id="mascot-title" className="mt-6 font-display text-5xl font-bold leading-[1.05] tracking-[-0.025em] sm:text-6xl lg:text-7xl">
            Kenalan, aku <span className={dark ? "text-sky" : "text-primary"}>Virty.</span>
          </h2>
          <div className={`mt-8 max-w-xl space-y-6 text-lg leading-[1.9] ${dark ? "text-white/70" : "text-navy/70"}`}>
            <p>
              Burung kecil dengan selera gaya yang besar. Aku hadir untuk menemanimu menjelajahi butik virtualy, dari rak
              pertama sampai fitting room.
            </p>
            <p>
              Ada yang mencari gaun untuk acara spesial. Ada yang ingin memastikan ukurannya pas sebelum datang ke butik. Apa
              pun ceritamu, aku bantu menemukan jalannya.
            </p>
          </div>
          <Link
            href="/simulation"
            className={`mt-10 inline-flex items-center gap-3 rounded-sm text-base font-semibold underline-offset-8 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower ${
              dark ? "text-sky" : "text-primary"
            }`}
          >
            Mulai jelajahi butik <Arrow />
          </Link>
        </div>
      </div>
    </section>
  );
}
