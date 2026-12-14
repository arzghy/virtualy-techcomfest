/**
 * Ilustrasi 2D full-bleed "Ruang Fitting Atelier & Peta Saku Virtualy" untuk halaman Login & Register.
 * Menyatu penuh dari tepi kiri ke kanan tanpa bingkai kartu kecil, dengan pencahayaan atelier alami
 * (sinar pagi / bulan & lentera dinding malam — tanpa ikon sparkle generik).
 */
"use client";

import { useState } from "react";
import { VirtyGreeting } from "@/components/landing/VirtyGreeting";

const GREETING_LINES = {
  login: [
    "Cermin fitting & koleksimu sudah siap!",
    "Yuk lanjut jelajahi butik lokal hari ini.",
    "Atau langsung buka dashboard tokomu.",
  ],
  register: [
    "Halo! Ini ruang atelier Virtualy-mu.",
    "Daftar dulu, lalu eksplor rak 3D & peta.",
    "Mau buka toko? Bisa dari dashboard nanti!",
  ],
} as const;

export function AuthBoutiqueScene({
  dark,
  mode,
  compact = false,
}: {
  dark: boolean;
  mode: "login" | "register";
  compact?: boolean;
}) {
  const [lineIndex, setLineIndex] = useState(0);
  const [bubbleVisible, setBubbleVisible] = useState(false);

  const lines = GREETING_LINES[mode];
  const isRegister = mode === "register";

  // Palet full-bleed menyatu dengan dinding & lantai AuthShell
  const wallBottom = dark ? "#182e54" : "#f4f9fc";
  const archBackdropTop = dark ? "#1b3769" : "#4169e1";
  const archBackdropBottom = dark ? "#0f1e3a" : "#6fa8e8";
  const floorColor = dark ? "#0d182c" : "#f2ece1";
  const rugMain = dark ? "#1b335a" : "#cfeff2";
  const rugBorder = dark ? "#6fa8e8" : "#1d3557";
  const ink = dark ? "#091120" : "#1d3557";
  const outline = dark ? "#8fcdf3" : "#1d3557";
  const brass = dark ? "#f3cf8a" : "#d9a452";
  const mirrorGlassTop = dark ? "#152a4d" : "#ffffff";
  const mirrorGlassBottom = dark ? "#1f3e70" : "#dff2fa";
  const warmGlow = dark ? "#fdecc8" : "#fff7e2";
  const cardBg = dark ? "#152745" : "#ffffff";
  const cardSoft = dark ? "#1f375e" : "#eef6fc";

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={compact ? "16 28 728 484" : "0 0 760 560"}
        fill="none"
        role="img"
        aria-label="Ilustrasi 2D penuh ruang fitting atelier Virtualy dengan cermin lengkung, rak busana lokal, kartu peta spasial, dan maskot Virty"
        className="block h-auto w-full"
      >
        <defs>
          {/* Gradasi dinding atas transparan agar menyatu tanpa garis potong ke latar panel */}
          <linearGradient id="atelierSeamlessWall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={wallBottom} stopOpacity="0" />
            <stop offset="52%" stopColor={wallBottom} stopOpacity="0.65" />
            <stop offset="100%" stopColor={wallBottom} stopOpacity="1" />
          </linearGradient>

          <linearGradient id="atelierArchGrad" x1="0" y1="0" x2="0.2" y2="1">
            <stop offset="0%" stopColor={archBackdropTop} />
            <stop offset="100%" stopColor={archBackdropBottom} />
          </linearGradient>

          <linearGradient id="atelierMirrorGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={mirrorGlassTop} />
            <stop offset="100%" stopColor={mirrorGlassBottom} />
          </linearGradient>

          <radialGradient id="atelierLampHalo" cx="50%" cy="42%" r="55%">
            <stop offset="0%" stopColor={warmGlow} stopOpacity={dark ? "0.45" : "0.52"} />
            <stop offset="100%" stopColor={warmGlow} stopOpacity="0" />
          </radialGradient>

          <linearGradient id="atelierSunShaft" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={dark ? "0.06" : "0.24"} />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="atelierSheenGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity={dark ? "0.22" : "0.66"} />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          <clipPath id="atelierPortalClip">
            <path d="M198 438V226c0-100.5 81.5-182 182-182s182 81.5 182 182v212H198Z" />
          </clipPath>

          <clipPath id="atelierMirrorClip">
            <path d="M292 442V238a88 88 0 0 1 176 0v204H292Z" />
          </clipPath>
        </defs>

        {/* Dinding bawah menyatu mulus & lantai parket penuh edge-to-edge */}
        <rect x="0" y="0" width="760" height="438" fill="url(#atelierSeamlessWall)" />
        <rect x="0" y="438" width="760" height="122" fill={floorColor} />
        <line x1="0" y1="438" x2="760" y2="438" stroke={outline} strokeOpacity="0.2" strokeWidth="2" />
        {/* Garis plint lantai halus */}
        <line x1="0" y1="428" x2="760" y2="428" stroke={outline} strokeOpacity="0.1" strokeWidth="1.5" />

        {/* Panelling dinding boiserie penuh kiri & kanan */}
        <rect
          x="22"
          y="88"
          width="156"
          height="322"
          rx="12"
          stroke={outline}
          strokeOpacity="0.11"
          strokeWidth="1.5"
        />
        <rect
          x="582"
          y="88"
          width="156"
          height="322"
          rx="12"
          stroke={outline}
          strokeOpacity="0.11"
          strokeWidth="1.5"
        />

        {/* Lengkung portal Royal Blue besar di belakang cermin */}
        <path
          d="M198 438V226c0-100.5 81.5-182 182-182s182 81.5 182 182v212H198Z"
          fill="url(#atelierArchGrad)"
        />

        {/* Pencahayaan alami di dalam portal (pengganti sparkle): sinar pagi miring atau bulan & bintang titik malam */}
        <g clipPath="url(#atelierPortalClip)">
          {dark ? (
            <g>
              {/* Bulan sabit lembut di sisi kiri atas portal */}
              <path
                d="M276 112a15 15 0 1 0 19 19 12 12 0 1 1-19-19Z"
                fill="#fdecc8"
                opacity="0.9"
              />
              {/* Titik bintang minimalis halus */}
              <circle cx="242" cy="158" r="1.8" fill="#cfeff2" opacity="0.75" />
              <circle cx="312" cy="96" r="1.4" fill="#cfeff2" opacity="0.65" />
              <circle cx="458" cy="108" r="1.8" fill="#cfeff2" opacity="0.75" />
              <circle cx="496" cy="146" r="1.5" fill="#8fcdf3" opacity="0.6" />
              <circle cx="520" cy="192" r="1.4" fill="#cfeff2" opacity="0.55" />
            </g>
          ) : (
            <g>
              {/* Berkas cahaya pagi miring yang lembut & arsitektural */}
              <polygon points="186,44 334,44 470,438 308,438" fill="url(#atelierSunShaft)" />
              <polygon points="368,44 452,44 580,438 492,438" fill="url(#atelierSunShaft)" opacity="0.65" />
            </g>
          )}
        </g>

        {/* Garis jahitan lengkung putus-putus di dalam portal */}
        <path
          d="M216 438V226c0-90.5 73.5-164 164-164s164 73.5 164 164v212"
          stroke="#cfeff2"
          strokeOpacity="0.34"
          strokeWidth="1.6"
          strokeDasharray="6 7"
        />

        {/* Lentera dinding kuningan minimalis di kiri dalam portal (aksen arsitektural pengganti sparkle) */}
        <g>
          <circle cx="258" cy="166" r="24" fill="url(#atelierLampHalo)" opacity="0.7" />
          <rect x="255" y="168" width="6" height="16" rx="3" fill={brass} stroke={ink} strokeWidth="1.4" />
          <circle cx="258" cy="164" r="6.5" fill={warmGlow} stroke={ink} strokeWidth="1.5" />
        </g>

        {/* Lampu bola gantung kuningan di puncak lengkung */}
        <g>
          <circle cx="380" cy="112" r="70" fill="url(#atelierLampHalo)" className="atelier-lamp-pulse" />
          <line x1="380" y1="44" x2="380" y2="82" stroke="#cfeff2" strokeWidth="2.2" />
          <rect x="371" y="80" width="18" height="8" rx="3" fill={brass} stroke={ink} strokeWidth="1.5" />
          <circle cx="380" cy="99" r="15" fill={warmGlow} stroke={ink} strokeWidth="1.8" />
          <path d="M374 94a7.5 7.5 0 0 1 8.5-4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Karpet oval bergaris jahit di lantai studio */}
        <ellipse
          cx="380"
          cy="478"
          rx="308"
          ry="48"
          fill={rugMain}
          stroke={rugBorder}
          strokeOpacity="0.35"
          strokeWidth="2.5"
        />
        <ellipse
          cx="380"
          cy="478"
          rx="286"
          ry="37"
          stroke="#4169e1"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeDasharray="7 6"
        />

        {/* ================= TENGAH: CERMIN LENGKUNG AR FITTING ================= */}
        <g>
          <ellipse cx="380" cy="462" rx="112" ry="13" fill={ink} fillOpacity="0.12" />

          {/* Bingkai luar cermin lengkung */}
          <path
            d="M280 456V238a100 100 0 0 1 200 0v218a10 10 0 0 1-10 10H290a10 10 0 0 1-10-10Z"
            fill={cardBg}
            stroke={ink}
            strokeWidth="2.6"
          />

          {/* Kaca cermin */}
          <path
            d="M292 442V238a88 88 0 0 1 176 0v204H292Z"
            fill="url(#atelierMirrorGrad)"
            stroke={outline}
            strokeOpacity="0.25"
            strokeWidth="1.5"
          />

          {/* Siluet pakaian unggulan + bingkai AR Try-On melayang di dalam cermin */}
          <g clipPath="url(#atelierMirrorClip)">
            <rect
              x="286"
              y="146"
              width="74"
              height="304"
              fill="url(#atelierSheenGrad)"
              className="atelier-mirror-sheen"
            />

            <path
              d="M292 406h176M310 422h140"
              stroke="#6fa8e8"
              strokeOpacity="0.22"
              strokeWidth="1.4"
            />

            {/* Siku bingkai pemindai AR Virtual Fitting (4 sudut) */}
            <g stroke="#4169e1" strokeWidth="2.4" strokeLinecap="round" strokeOpacity={dark ? "0.95" : "0.75"}>
              <path d="M314 230v-14h14" />
              <path d="M446 230v-14h-14" />
              <path d="M314 384v14h14" />
              <path d="M446 384v14h-14" />
            </g>

            {/* Busana 2D tailored di atas gantungan kayu yang melayang lembut */}
            <g className="atelier-garment-float">
              <path
                d="M380 222c0-5 4-8 8-8 3.6 0 6.5 2.5 6.5 5.8 0 3.2-3 4.8-6.5 6.4L380 230"
                stroke={brass}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M380 230l-40 20c-3 1.5-2 5.5 1.5 5.5h77c3.5 0 4.5-4 1.5-5.5L380 230Z"
                fill={brass}
                stroke={ink}
                strokeWidth="1.8"
                strokeLinejoin="round"
              />

              {isRegister ? (
                /* Mode Register: Jaket Varsity / Bomber Modern Biru Royal & Putih */
                <g>
                  <path
                    d="M342 256l-23 25 14 70 21-4-6-55"
                    fill="#ffffff"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M418 256l23 25-14 70-21-4 6-55"
                    fill="#ffffff"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M343 256h74l-4 108h-66l-4-108Z"
                    fill="#4169e1"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path d="M362 256c4 10 32 10 36 0" fill="#1d3557" stroke={ink} strokeWidth="2" />
                  <rect x="347" y="352" width="66" height="12" rx="3" fill="#1d3557" stroke={ink} strokeWidth="1.8" />
                  <line x1="351" y1="358" x2="409" y2="358" stroke="#cfeff2" strokeWidth="1.8" />
                  <line x1="380" y1="264" x2="380" y2="352" stroke="#cfeff2" strokeWidth="1.8" />
                  <circle cx="380" cy="284" r="2.4" fill="#ffffff" />
                  <circle cx="380" cy="306" r="2.4" fill="#ffffff" />
                  <circle cx="380" cy="328" r="2.4" fill="#ffffff" />
                  <path
                    d="M393 286l5 12 5-12"
                    stroke="#cfeff2"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              ) : (
                /* Mode Login: Blazer Atelier Tailored dengan kerah lapel Sky Blue */
                <g>
                  <path
                    d="M343 256l-21 28 12 76 20-3-5-60"
                    fill="#3458cc"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M417 256l21 28-12 76-20-3 5-60"
                    fill="#3458cc"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path d="M366 256h28l-14 50-14-50Z" fill="#ffffff" stroke={ink} strokeWidth="1.8" />
                  <path
                    d="M343 256h25l12 48 12-48h25l-5 116h-64l-5-116Z"
                    fill="#4169e1"
                    stroke={ink}
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M366 256l-13 21 13 8 14 19"
                    fill="#8fcdf3"
                    stroke={ink}
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M394 256l13 21-13 8-14 19"
                    fill="#8fcdf3"
                    stroke={ink}
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                  <circle cx="380" cy="318" r="2.9" fill={brass} stroke={ink} strokeWidth="1.2" />
                  <circle cx="380" cy="338" r="2.9" fill={brass} stroke={ink} strokeWidth="1.2" />
                  <line x1="355" y1="342" x2="370" y2="342" stroke="#cfeff2" strokeWidth="2.2" strokeLinecap="round" />
                  <line x1="390" y1="342" x2="405" y2="342" stroke="#cfeff2" strokeWidth="2.2" strokeLinecap="round" />
                </g>
              )}
            </g>

            {/* Label tag ukuran kecil di bawah bingkai AR */}
            <rect
              x="332"
              y="412"
              width="96"
              height="18"
              rx="9"
              fill={dark ? "#132240" : "#1d3557"}
              fillOpacity="0.9"
            />
            <circle cx="345" cy="421" r="3" fill="#8fcdf3" />
            <rect x="353" y="418.5" width="60" height="5" rx="2.5" fill="#cfeff2" fillOpacity="0.85" />
          </g>

          {/* Kaki penyangga bawah cermin */}
          <rect x="304" y="454" width="152" height="7" rx="3.5" fill={brass} stroke={ink} strokeWidth="1.6" />
        </g>

        {/* ================= KIRI: RAK BUSANA BERODA & KOTAK PARCEL ================= */}
        <g>
          <ellipse cx="132" cy="472" rx="82" ry="10" fill={ink} fillOpacity="0.12" />

          <path
            d="M54 464V262a15 15 0 0 1 15-15h126a15 15 0 0 1 15 15v202"
            stroke={ink}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <line x1="48" y1="442" x2="216" y2="442" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          <circle cx="58" cy="468" r="5.5" fill={brass} stroke={ink} strokeWidth="1.8" />
          <circle cx="206" cy="468" r="5.5" fill={brass} stroke={ink} strokeWidth="1.8" />

          {/* 1. Kemeja putih berlipit */}
          <path d="M82 247v11" stroke={brass} strokeWidth="2" />
          <path
            d="M66 266l16-8 16 8 6 20-8 4-3-11v80H71v-80l-3 11-8-4 6-20Z"
            fill="#ffffff"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="82" y1="262" x2="82" y2="357" stroke="#cfeff2" strokeWidth="1.6" />

          {/* 2. Rompi rajut Sky Blue */}
          <path d="M118 247v11" stroke={brass} strokeWidth="2" />
          <path
            d="M103 266l15-8 15 8 3 86h-36l3-86Z"
            fill="#8fcdf3"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M110 263l8 12 8-12" stroke={ink} strokeWidth="1.8" strokeLinejoin="round" />
          <line x1="103" y1="338" x2="133" y2="338" stroke="#ffffff" strokeWidth="2" />

          {/* 3. Gaun / Tunik Navy */}
          <path d="M154 247v11" stroke={brass} strokeWidth="2" />
          <path
            d="M139 266l15-8 15 8 9 100h-48l9-100Z"
            fill="#1d3557"
            stroke={ink}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="136" y1="312" x2="172" y2="312" stroke={brass} strokeWidth="2.5" />

          {/* 4. Tas jinjing Ice Mist di ujung palang */}
          <path d="M184 247v13" stroke={brass} strokeWidth="2" />
          <path d="M178 269c0-7.5 12-7.5 12 0" stroke={ink} strokeWidth="2" />
          <rect
            x="171"
            y="269"
            width="26"
            height="30"
            rx="5"
            fill="#cfeff2"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="184" cy="282" r="2.3" fill="#4169e1" />

          {/* Kotak parcel butik di rak bawah */}
          <rect x="66" y="408" width="64" height="32" rx="5" fill="#ffffff" stroke={ink} strokeWidth="2" />
          <rect x="63" y="402" width="70" height="9" rx="3" fill="#4169e1" stroke={ink} strokeWidth="1.8" />
          <line x1="98" y1="402" x2="98" y2="440" stroke="#8fcdf3" strokeWidth="2.5" />

          <rect x="140" y="416" width="56" height="24" rx="5" fill="#cfeff2" stroke={ink} strokeWidth="2" />
          <rect x="138" y="411" width="60" height="8" rx="3" fill="#1d3557" stroke={ink} strokeWidth="1.6" />
        </g>

        {/* Kipas swatch warna kain di dinding kiri atas */}
        <g transform="translate(92 140)">
          <rect
            x="0"
            y="0"
            width="32"
            height="52"
            rx="6"
            fill="#cfeff2"
            stroke={ink}
            strokeWidth="2"
            transform="rotate(-18 16 44)"
          />
          <rect
            x="0"
            y="0"
            width="32"
            height="52"
            rx="6"
            fill="#8fcdf3"
            stroke={ink}
            strokeWidth="2"
            transform="rotate(-3 16 44)"
          />
          <rect
            x="0"
            y="0"
            width="32"
            height="52"
            rx="6"
            fill="#4169e1"
            stroke={ink}
            strokeWidth="2"
            transform="rotate(14 16 44)"
          />
          <circle cx="16" cy="44" r="3.6" fill="#ffffff" stroke={ink} strokeWidth="1.8" />
        </g>

        {/* ================= KANAN ATAS: KARTU PETA SPASIAL LIPAT ================= */}
        <g className="atelier-card-bob">
          <rect
            x="530"
            y="112"
            width="162"
            height="112"
            rx="18"
            fill={cardBg}
            stroke={ink}
            strokeWidth="2.4"
          />
          <rect x="543" y="124" width="136" height="66" rx="11" fill={cardSoft} />
          <path
            d="M552 180c20-15 35-12 52-26s31-13 64-20"
            stroke="#6fa8e8"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            d="M558 142c20 10 40 22 66 34"
            stroke="#8fcdf3"
            strokeWidth="2.2"
            strokeDasharray="4 4"
            strokeLinecap="round"
          />
          <path
            d="M618 131c-9 0-16 7-16 15.8 0 11.4 16 23.2 16 23.2s16-11.8 16-23.2c0-8.8-7-15.8-16-15.8Z"
            fill="#4169e1"
            stroke={ink}
            strokeWidth="2"
          />
          <circle cx="618" cy="146" r="5" fill="#ffffff" />
          <rect x="545" y="201" width="72" height="7.5" rx="3.75" fill={ink} fillOpacity={dark ? "0.7" : "0.85"} />
          <rect x="626" y="201" width="50" height="7.5" rx="3.75" fill="#4169e1" fillOpacity="0.85" />
        </g>

        {/* ================= KANAN BAWAH: KURSI OTTOMAN BELUDRU TEMPAT VIRTY ================= */}
        <g>
          <ellipse cx="612" cy="482" rx="80" ry="12" fill={ink} fillOpacity="0.14" />
          <line x1="564" y1="458" x2="558" y2="480" stroke={brass} strokeWidth="4.2" strokeLinecap="round" />
          <line x1="660" y1="458" x2="666" y2="480" stroke={brass} strokeWidth="4.2" strokeLinecap="round" />
          <rect
            x="540"
            y="406"
            width="144"
            height="54"
            rx="26"
            fill="#4169e1"
            stroke={ink}
            strokeWidth="2.4"
          />
          <path
            d="M550 429h124"
            stroke="#cfeff2"
            strokeOpacity="0.65"
            strokeWidth="2"
            strokeDasharray="6 5"
          />
          {/* Dudukan atas ottoman (y = 406 -> tempat Virty berdiri) */}
          <ellipse cx="612" cy="415" rx="52" ry="6.5" fill="#8fcdf3" fillOpacity="0.35" />
        </g>

        {/* Tanaman monstera mungil di sudut kanan */}
        <g>
          <path d="M694 434h32l-5 30h-22l-5-30Z" fill="#ffffff" stroke={ink} strokeWidth="2" />
          <path d="M710 434c-15-15-15-36 0-45 15 9 15 30 0 45Z" fill="#6fa8e8" stroke={ink} strokeWidth="1.8" />
          <path d="M710 434c4-19 19-30 30-26-2 15-15 26-30 26Z" fill="#8fcdf3" stroke={ink} strokeWidth="1.8" />
          <path d="M710 434c-6-17-21-26-30-19 4 13 15 19 30 19Z" fill="#cfeff2" stroke={ink} strokeWidth="1.8" />
        </g>
      </svg>

      {/* Virty interaktif menapak tepat di atas kursi ottoman kanan */}
      <div
        className={`absolute z-20 -translate-x-1/2 translate-y-[10%] ${
          compact ? "bottom-[21.8%] left-[81.9%]" : "bottom-[27.3%] left-[80.5%]"
        }`}
      >
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute bottom-full right-0 mb-1.5 origin-bottom-right whitespace-nowrap rounded-full border border-navy/10 bg-white px-3 py-1 text-[11px] font-semibold text-[#1d3557] shadow-[0_8px_20px_-6px_rgba(14,28,68,0.28)] transition-[opacity,transform] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:scale-100 ${
            bubbleVisible
              ? "scale-100 opacity-100 duration-[180ms]"
              : "scale-95 opacity-0 duration-[135ms]"
          }`}
        >
          {lines[lineIndex % lines.length]}
        </div>

        <VirtyGreeting
          compact
          className={
            compact
              ? "!w-12 sm:!w-14 focus-visible:outline-primary"
              : "!w-20 sm:!w-24 xl:!w-[110px] focus-visible:outline-primary"
          }
          onGreet={() => {
            setLineIndex((n) => (n + 1) % lines.length);
            setBubbleVisible(true);
          }}
          onProximityChange={setBubbleVisible}
        />
      </div>
    </div>
  );
}
