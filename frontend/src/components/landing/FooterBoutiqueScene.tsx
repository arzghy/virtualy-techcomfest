// Panorama ilustrasi deretan butik fashion lokal dengan Virty interaktif di atas atap studio.
"use client";

import { useState } from "react";
import { VirtyGreeting } from "./VirtyGreeting";

export function FooterBoutiqueScene({ dark }: { dark: boolean }) {
  const [greetingVisible, setGreetingVisible] = useState(false);

  const wallMain = dark ? "#192d52" : "#355ad2";
  const wallSoft = dark ? "#1d3557" : "#2f53c7";
  const trimLight = dark ? "#8fcdf3" : "#cfeff2";
  const accentBlue = dark ? "#6fa8e8" : "#8fcdf3";
  const deepInk = dark ? "#0c172b" : "#1d3557";
  const glassFill = dark ? "#fdecc8" : "#eaf6fb";
  const groundFill = dark ? "#0c172b" : "#2e52c2";

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox="0 0 1440 280"
        fill="none"
        aria-hidden="true"
        className="-mb-px block h-auto w-full"
      >
        <defs>
          <linearGradient id="footerSkyFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={dark ? "#132240" : "#4169e1"} stopOpacity="0" />
            <stop offset="100%" stopColor={dark ? "#1b2f58" : "#6fa8e8"} stopOpacity="0.28" />
          </linearGradient>
          <radialGradient id="footerLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={dark ? "#fdecc8" : "#cfeff2"} stopOpacity="0.65" />
            <stop offset="100%" stopColor={dark ? "#fdecc8" : "#cfeff2"} stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1440" height="268" fill="url(#footerSkyFade)" />

        {/* Lapisan 1: Langit pagi berawan & burung / langit malam berbulan & bintang */}
        {dark ? (
          <g fill="#cfeff2" opacity="0.82">
            <path d="M188 42a16 16 0 1 0 21 21 13 13 0 1 1-21-21Z" fill="#fdecc8" />
            <circle cx="318" cy="52" r="2" />
            <circle cx="546" cy="36" r="1.8" />
            <circle cx="888" cy="48" r="2.2" />
            <circle cx="1012" cy="34" r="1.6" />
            <circle cx="1296" cy="44" r="2" />
          </g>
        ) : (
          <g>
            <g className="footer-cloud-drift" opacity="0.34" fill="#ffffff">
              <path d="M126 68h118a18 18 0 0 0-12-30 24 24 0 0 0-46-6 20 20 0 0 0-34 8 15 15 0 0 0-26 28Z" />
              <path d="M840 54h132a18 18 0 0 0-14-31 26 26 0 0 0-49-6 22 22 0 0 0-39 9 16 16 0 0 0-30 28Z" />
              <path d="M1210 64h96a14 14 0 0 0-10-24 20 20 0 0 0-38-5 17 17 0 0 0-28 6 13 13 0 0 0-20 23Z" />
            </g>
            <g stroke="#cfeff2" strokeWidth="1.8" strokeLinecap="round" opacity="0.72">
              <path d="M402 44q6-6 12 0q6-6 12 0" />
              <path d="M438 56q5-5 10 0q5-5 10 0" />
              <path d="M808 42q5-5 10 0q5-5 10 0" />
            </g>
          </g>
        )}

        {/* Lapisan 2: Siluet atap gedung kota jauh untuk kedalaman */}
        <path
          d="M0 268V194h78v-24h92v24h108v-36h86v36h174v-28h112v28h146v-42h98v42h158v-22h110v22h192v-34h86v108H0Z"
          fill={dark ? "#101c35" : "#3255c8"}
          opacity="0.7"
        />

        {/* Lapisan 3: Fasad butik kiri dengan etalase koleksi & papan nama gantung */}
        <g>
          <rect x="56" y="108" width="374" height="160" rx="8" fill={wallMain} stroke={trimLight} strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M46 108h394l-14-20H60l-14 20Z" fill={deepInk} />
          {/* Tenda bergaris */}
          <path d="M84 140h214l-10 24H74l10-24Z" fill="#ffffff" fillOpacity="0.92" />
          <path d="M110 140h28l-6 24h-28l6-24Zm56 0h28l-6 24h-28l6-24Zm56 0h28l-6 24h-28l6-24Z" fill={accentBlue} />
          {/* Etalase kaca melengkung + rak 3 busana */}
          <rect x="86" y="172" width="196" height="82" rx="14" fill={glassFill} fillOpacity={dark ? 0.88 : 0.94} stroke={deepInk} strokeWidth="2" />
          <line x1="108" y1="194" x2="260" y2="194" stroke={deepInk} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M126 196h24l4 44h-32l4-44Z" fill="#4169e1" />
          <path d="M170 196h28l2 34h-32l2-34Z" fill="#8fcdf3" />
          <path d="M214 196h22l8 46h-38l8-46Z" fill={deepInk} />
          {/* Pintu lengkung butik */}
          <path d="M318 268v-74a34 34 0 0 1 68 0v74h-68Z" fill={wallSoft} stroke={trimLight} strokeOpacity="0.5" strokeWidth="2" />
          <path d="M330 268v-70a22 22 0 0 1 44 0v70h-44Z" fill={glassFill} fillOpacity="0.82" />
          <circle cx="366" cy="232" r="2.6" fill={deepInk} />
          {/* Papan nama gantung beranimasi */}
          <line x1="430" y1="118" x2="466" y2="118" stroke={trimLight} strokeWidth="2.5" strokeLinecap="round" />
          <g className="footer-sign-sway">
            <line x1="454" y1="118" x2="454" y2="132" stroke={trimLight} strokeWidth="2" />
            <rect x="434" y="132" width="40" height="32" rx="8" fill="#ffffff" stroke={deepInk} strokeWidth="2" />
            <path d="M454 140a3 3 0 0 1 3 3c0 1.4-3 2.5-3 2.5l-12 8h24l-12-8" stroke="#4169e1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>

        {/* Lapisan 4: Paviliun halaman tengah, lampu jalan, manekin & pin peta spasial */}
        <g>
          <circle cx="508" cy="140" r="38" fill="url(#footerLampGlow)" />
          <line x1="508" y1="146" x2="508" y2="268" stroke={trimLight} strokeWidth="3" />
          <circle cx="508" cy="140" r="7" fill="#ffffff" stroke={deepInk} strokeWidth="2" />
          <rect x="548" y="134" width="336" height="134" rx="10" fill={wallSoft} stroke={trimLight} strokeOpacity="0.26" strokeWidth="1.5" />
          <path d="M656 268V172a60 60 0 0 1 120 0v96H656Z" fill={glassFill} fillOpacity={dark ? 0.9 : 0.94} stroke={deepInk} strokeWidth="2.5" />
          {/* Siluet manekin Atelier tengah */}
          <path d="M716 178v10m-14 4h28l-6 30h-16l-6-30Zm14 30v36m-14 0h28" stroke={deepInk} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M700 194h32l-4 24h-24l-4-24Z" fill="#4169e1" fillOpacity="0.88" />
          {/* Pot tanaman hias simetris */}
          <path d="M582 246h28l-4 22h-20l-4-22Zm236 0h28l-4 22h-20l-4-22Z" fill={deepInk} />
          <path d="M596 246c-12-14-10-30 0-34 10 4 12 20 0 34Zm236 0c-12-14-10-30 0-34 10 4 12 20 0 34Z" fill={trimLight} fillOpacity="0.85" />
          {/* Pin lokasi spasial Mapbox melayang di tengah */}
          <g className="footer-pin-float">
            <path d="M716 62c-16 0-28 12.2-28 27.5C688 109.2 716 130 716 130s28-20.8 28-40.5C744 74.2 732 62 716 62Z" fill="#ffffff" stroke={deepInk} strokeWidth="2.5" />
            <circle cx="716" cy="89" r="9" fill="#4169e1" />
          </g>
        </g>

        {/* Lapisan 5: Studio butik dua lantai kanan dengan atap datar tempat Virty bertengger */}
        <g>
          <rect x="944" y="138" width="440" height="130" rx="8" fill={wallMain} stroke={trimLight} strokeOpacity="0.28" strokeWidth="1.5" />
          {/* Atap lantai dua tempat Virty duduk (y = 104, x = 1030..1240) */}
          <rect x="1030" y="104" width="210" height="36" rx="4" fill={wallSoft} stroke={trimLight} strokeOpacity="0.35" strokeWidth="1.5" />
          <line x1="1024" y1="104" x2="1246" y2="104" stroke={trimLight} strokeWidth="3.5" strokeLinecap="round" />
          {/* Tenda studio kanan */}
          <path d="M968 158h178l-8 22H960l8-22Z" fill="#ffffff" fillOpacity="0.92" />
          <path d="M992 158h24l-5 22h-24l5-22Zm48 0h24l-5 22h-24l5-22Zm48 0h24l-5 22h-24l5-22Z" fill={accentBlue} />
          {/* Jendela lipatan pakaian */}
          <rect x="974" y="190" width="144" height="58" rx="10" fill={glassFill} fillOpacity={dark ? 0.88 : 0.94} stroke={deepInk} strokeWidth="2" />
          <line x1="990" y1="222" x2="1102" y2="222" stroke={deepInk} strokeWidth="2" />
          <rect x="996" y="206" width="32" height="14" rx="3" fill="#4169e1" />
          <rect x="1034" y="210" width="28" height="10" rx="3" fill="#8fcdf3" />
          <rect x="1068" y="204" width="28" height="16" rx="3" fill={deepInk} />
          {/* Cermin tinggi ruang fitting & pintu sudut */}
          <path d="M1146 268v-86a24 24 0 0 1 48 0v86h-48Z" fill={glassFill} fillOpacity="0.9" stroke={deepInk} strokeWidth="2" />
          <path d="M1156 196l26-26m-26 42l30-30" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M1238 268v-80a32 32 0 0 1 64 0v80h-64Z" fill={wallSoft} stroke={trimLight} strokeOpacity="0.5" strokeWidth="2" />
          <path d="M1250 268v-74a20 20 0 0 1 40 0v74h-40Z" fill={glassFill} fillOpacity="0.82" />
        </g>

        {/* Trotoar jalan butik yang menyatu ke blok wordmark bawah */}
        <rect x="0" y="268" width="1440" height="14" fill={groundFill} />
        <line x1="0" y1="268" x2="1440" y2="268" stroke={trimLight} strokeOpacity="0.4" strokeWidth="1.5" />
      </svg>

      {/* Virty interaktif menapak tepat di atas garis atap butik kanan (y = 104 / 280 = 62.85% dari bawah) */}
      <div className="absolute bottom-[62.85%] left-[78.8%] z-20 -translate-x-1/2 translate-y-[13%]">
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute bottom-full right-0 mb-1 origin-bottom whitespace-nowrap rounded-full border border-white/60 bg-white px-3 py-1 text-[11px] font-semibold text-[#1d3557] shadow-[0_8px_20px_-6px_rgba(14,28,68,0.35)] transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] sm:left-1/2 sm:right-auto sm:-translate-x-1/2 ${
            greetingVisible ? "scale-100 opacity-100" : "scale-95 opacity-0"
          }`}
        >
          Sampai jumpa di butik!
        </div>

        <VirtyGreeting
          compact
          className="!w-12 sm:!w-16 md:!w-20 lg:!w-24 focus-visible:outline-white"
          onGreet={() => setGreetingVisible(true)}
          onProximityChange={setGreetingVisible}
        />
      </div>
    </div>
  );
}
