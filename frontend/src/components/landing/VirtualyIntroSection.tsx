/** Pengantar editorial Virtualy yang menjembatani hero ke dunia penemuan brand fesyen lokal Indonesia. */
"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  AtelierSilhouetteVector,
  BoutiqueArchVector,
  FittingMirrorVector,
  GarmentTagVector,
} from "./FashionVectors";
import { ScrollReveal } from "./ScrollReveal";
import { WordReveal } from "./WordReveal";

const DISCOVERY_PILLARS = [
  {
    icon: BoutiqueArchVector,
    title: "Peta brand lokal",
    detail: "Temukan toko dan atelier fesyen UMKM di sekitarmu tanpa tersesat di feed umum.",
    href: "#for-shops",
  },
  {
    icon: GarmentTagVector,
    title: "Identitas & koleksi 3D",
    detail: "Kenali karakter bahan, siluet, dan cerita tiap brand lokal sebelum berkunjung.",
    href: "#teleport-toko",
  },
  {
    icon: FittingMirrorVector,
    title: "Coba gaya di browser",
    detail: "Padu padan warna dan potongan langsung secara lokal sebelum datang ke butik.",
    href: "#fitting",
  },
] as const;

export default function VirtualyIntroSection() {
  return (
    <section
      aria-labelledby="virtualy-story-heading"
      className="editorial-hero-bridge fashion-linen-dark relative overflow-hidden border-t border-white/10 text-white"
    >
      <div className="mx-auto max-w-[1440px] px-6 py-20 sm:px-12 lg:px-24 lg:py-28">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-7">
            <h2
              id="virtualy-story-heading"
              className="max-w-[680px] text-[32px] font-semibold leading-[1.12] tracking-[-0.03em] text-white sm:text-[46px] lg:text-[54px]"
            >
              <WordReveal lines={["Brand lokal Indonesia,", "lebih dekat untuk dijelajahi."]} />
            </h2>

            <p className="mt-6 max-w-[560px] text-[15px] leading-[1.7] text-white/75 sm:text-[16px]">
              Virtualy menghadirkan ruang eksplorasi digital untuk mengenal identitas, cerita, dan
              koleksi UMKM fesyen lokal, dari peta lokasi, ruang etalase virtual, hingga kunjungan
              langsung ke butik fisik.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <a
                href="#teleport-toko"
                className="vy-btn hero-cta-sheen inline-flex h-[52px] items-center justify-center gap-2 rounded-full bg-white px-7 text-[14px] font-semibold text-[#0d1829] shadow-[0_12px_32px_rgba(0,0,0,0.3)] hover:bg-[#f4f8fb]"
              >
                <span>Jelajahi toko virtual</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>

              <Link
                href="/login"
                className="vy-btn inline-flex h-[52px] items-center justify-center rounded-full border border-white/20 bg-white/5 px-7 text-[14px] font-semibold text-white backdrop-blur-md hover:border-white/40 hover:bg-white/10"
              >
                Daftarkan brand lokalmu
              </Link>
            </div>
          </div>

          <ScrollReveal delayMs={80} className="lg:col-span-5">
            <div className="relative mx-auto max-w-[380px] rounded-[28px] border border-white/12 bg-white/[0.04] p-7 backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-4 text-[12px] text-white/65">
                <span className="font-brand text-[16px] font-bold tracking-[-0.02em] text-white">
                  virtualy<span className="text-[#8fcdf3]">.</span>
                </span>
                <span>Kurasi Fesyen Lokal</span>
              </div>

              <div className="mx-auto my-5 max-w-[200px] text-[#cfeff2]">
                <AtelierSilhouetteVector />
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-4 text-[12px] text-white/70">
                <span>Eksplorasi ruang &amp; koleksi</span>
                <span className="font-semibold text-[#8fcdf3]">O2O UMKM</span>
              </div>
            </div>
          </ScrollReveal>
        </div>

        <div className="mt-16 grid grid-cols-1 gap-5 border-t border-white/10 pt-10 md:grid-cols-3 lg:gap-8">
          {DISCOVERY_PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <ScrollReveal key={item.title} delayMs={idx * 70}>
                <a
                  href={item.href}
                  className="group flex h-full flex-col justify-between rounded-[20px] border border-white/10 bg-white/[0.03] p-6 transition-colors duration-200 hover:border-[#8fcdf3]/45 hover:bg-white/[0.06]"
                >
                  <div>
                    <Icon className="size-8 text-[#8fcdf3]" />
                    <h3 className="mt-4 text-[16px] font-semibold text-white">{item.title}</h3>
                    <p className="mt-2 text-[13.5px] leading-[1.6] text-white/70">{item.detail}</p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#8fcdf3] group-hover:text-white">
                    Pelajari alurnya <span aria-hidden="true">→</span>
                  </span>
                </a>
              </ScrollReveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
