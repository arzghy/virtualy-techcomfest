/** Kartu Virtualy Pickup Pass (kode pesanan, tombol salin, dan kode QR pengambilan di toko). */
"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

const QR_TILES: readonly [number, number][] = [
  [0, 0], [1, 0], [2, 0], [3, 0], [5, 0], [6, 0],
  [0, 1], [3, 1], [6, 1],
  [0, 2], [2, 2], [3, 2], [4, 2], [6, 2],
  [0, 3], [2, 3], [5, 3], [6, 3],
  [0, 4], [1, 4], [2, 4], [4, 4], [5, 4], [6, 4],
  [0, 5], [3, 5], [4, 5], [6, 5],
  [0, 6], [1, 6], [2, 6], [3, 6], [5, 6], [6, 6],
];

export default function PickupPassCard({
  dark,
  cardTitle,
  badge,
}: {
  dark: boolean;
  cardTitle: string;
  badge: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText("VL-24K8-7M");
    } catch {
      // Clipboard bisa dibatasi di sebagian konteks; status tombol tetap memberi umpan balik.
    }
    setCopied(true);
  };

  return (
    <div
      className={`vy-frame-shadow vy-frame-shadow--deep relative mx-auto w-full max-w-[470px] overflow-hidden rounded-[24px] border lg:ml-auto lg:mr-0 ${
        dark ? "border-[#8fcdf3]/20 bg-[#101c34] text-white" : "border-white/60 bg-white text-[#1d3557]"
      }`}
    >
      <div className="bg-[#4169e1] px-5 py-5 text-white sm:px-7 sm:py-7">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-white/90">
          VIRTUALY · PICKUP PASS
        </p>
        <p
          key={cardTitle}
          className="vy-swap-in mt-2.5 text-[19px] font-semibold leading-[1.3] sm:text-[21px]"
        >
          {cardTitle}
        </p>
      </div>

      <div className="p-4 sm:p-7">
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold leading-[1.4]">Atelier Loka · Bandung</p>
            <p
              className={`mt-5 text-[9.5px] font-semibold uppercase tracking-[0.08em] ${
                dark ? "text-[#b8c9da]" : "text-[#485c73]"
              }`}
            >
              KODE PESANAN
            </p>

            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <p className="text-[17px] font-bold tracking-[0.02em] tabular-nums sm:text-[21px]">
                VL-24K8-7M
              </p>

              <button
                type="button"
                onClick={handleCopyCode}
                aria-label="Salin kode pesanan VL-24K8-7M"
                className={`vy-btn inline-flex min-h-[36px] items-center gap-1.5 rounded-[8px] border px-3 text-[11px] font-semibold ${
                  dark
                    ? "border-white/15 bg-[#222733] text-[#8fcdf3] hover:border-[#8fcdf3]"
                    : "border-[#d7e6ec] bg-[#f8fcfd] text-[#3257d0] hover:border-[#4169e1]"
                }`}
              >
                {copied ? (
                  <span key="copied" className="vy-swap-in inline-flex items-center gap-1">
                    <Check className="size-3.5" aria-hidden="true" />
                    Tersalin
                  </span>
                ) : (
                  <span key="copy" className="vy-swap-in inline-flex items-center gap-1">
                    <Copy className="size-3.5" aria-hidden="true" />
                    Salin
                  </span>
                )}
              </button>
            </div>
          </div>

          <div
            className={`shrink-0 rounded-[10px] border p-1 ${
              dark ? "border-white/15 bg-white" : "border-[#d7e6ec] bg-[#faf8f4]"
            }`}
          >
            <svg
              width="116"
              height="116"
              viewBox="0 0 126 126"
              shapeRendering="crispEdges"
              role="img"
              aria-label="Contoh kode QR pengambilan voucher VL-24K8-7M"
              className="block size-[84px] sm:size-[116px]"
            >
              {QR_TILES.map(([col, row]) => (
                <rect
                  key={`${col}-${row}`}
                  x={14 + col * 14}
                  y={14 + row * 14}
                  width="10"
                  height="10"
                  rx="1"
                  fill="#1D3557"
                />
              ))}
            </svg>
          </div>
        </div>

        <p className={`mt-5 text-[11.5px] leading-[1.5] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
          Tunjukkan kode ini saat tiba di butik.
        </p>

        <div className="relative my-5">
          <span
            aria-hidden="true"
            className={`absolute -left-[26px] top-1/2 size-5 -translate-y-1/2 rounded-full sm:-left-9 ${
              dark ? "bg-[#132240]" : "bg-[#4169e1]"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute -right-[26px] top-1/2 size-5 -translate-y-1/2 rounded-full sm:-right-9 ${
              dark ? "bg-[#132240]" : "bg-[#4169e1]"
            }`}
          />
          <hr className={`border-0 border-t border-dashed ${dark ? "border-white/15" : "border-[#cbd9e6]"}`} />
        </div>

        <p
          className={`text-[9.5px] font-semibold uppercase tracking-[0.08em] ${
            dark ? "text-[#b8c9da]" : "text-[#485c73]"
          }`}
        >
          STATUS
        </p>
        <span
          key={badge}
          className={`vy-swap-in mt-2 inline-flex h-7 items-center rounded-full px-4 text-[10.5px] font-semibold ${
            dark ? "bg-[#222733] text-[#8fcdf3]" : "bg-[#8fcdf3]/35 text-[#1d3557]"
          }`}
        >
          {badge}
        </span>

        <p className={`mt-5 text-[10.5px] leading-[1.45] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
          QR hanya berlaku untuk satu kali penukaran.
        </p>
      </div>
    </div>
  );
}
