"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/theme-provider";
import "@/components/landing/landing.css";

const mascotLines = [
  "Siap masuk dan menata koleksi butikmu?",
  "Pajangan 3D menunggumu di dalam.",
  "Kamu juga bisa cek toko sekitar di peta nanti.",
];

export function LoginHero2D() {
  const { resolvedTheme } = useTheme();
  const dark = resolvedTheme === "dark";

  const [taps, setTaps] = useState(0);
  const [happy, setHappy] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const greet = () => {
    setTaps((n) => n + 1);
    setHappy(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setHappy(false), 2100);
  };

  const wallFill = dark ? "#142642" : "#DCEEF4";
  const wallPanelStroke = dark ? "#2C4875" : "#B4D6E4";
  const trimFill = dark ? "#1B3154" : "#F3F8FA";
  const floorFill = dark ? "#121E32" : "#E6E4DC";
  const rugBase = dark ? "#193053" : "#DDF0F3";
  const rugBorder = dark ? "#6FA8E8" : "#1D3557";
  const frameStroke = dark ? "#0D1829" : "#1D3557";
  const windowSky = dark ? "#091326" : "#8FCDF3";
  const windowLower = dark ? "#1B315C" : "#F6EBDC";
  const curtainFill = dark ? "#1C3559" : "#E6F6FA";
  const shelfFill = dark ? "#243D66" : "#FFFFFF";
  const vitrineGlass = dark ? "rgba(143, 205, 243, 0.14)" : "rgba(255, 255, 255, 0.45)";

  return (
    <section
      aria-label="Ilustrasi 2D butik Virtualy dan maskot Virty"
      className="relative flex flex-col justify-between overflow-hidden bg-ice px-6 pb-8 pt-7 text-navy transition-colors duration-500 dark:bg-night dark:text-white sm:px-10 sm:pb-10 sm:pt-9 lg:sticky lg:top-0 lg:h-[100dvh] lg:px-14 lg:py-12"
    >
      {/* Top-left floating wordmark (no navbar) */}
      <div className="relative z-20 flex items-center justify-between">
        <Link
          href="/"
          aria-label="virtualy, kembali ke beranda"
          className="inline-block rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower"
        >
          <span
            className={`font-display text-[1.5rem] font-bold tracking-[-0.025em] ${
              dark ? "text-white" : "text-navy"
            }`}
          >
            virtualy<span className="inline-block scale-125 font-black text-primary">.</span>
          </span>
        </Link>
      </div>

      {/* Central 2D architectural boutique scene + interactive Virty */}
      <div className="relative mx-auto my-6 w-full max-w-[680px] lg:my-auto">
        <div
          className={`relative overflow-hidden rounded-2xl border transition-colors duration-500 ${
            dark ? "border-white/10 bg-[#0F1D34]" : "border-navy/10 bg-[#F2FAFC]"
          }`}
        >
          {/* 2D Boutique SVG echoing the 3D Hero composition */}
          <svg
            viewBox="0 0 800 500"
            className="block h-auto w-full select-none"
            role="img"
            aria-label="Butik Virtualy 2D dengan rak pakaian, lemari pajangan, jendela kota, dan lampu gantung"
          >
            <defs>
              <linearGradient id="login-win-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={windowSky} />
                <stop offset="100%" stopColor={windowLower} />
              </linearGradient>
              <linearGradient id="login-lamp-cone" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFF4DF" stopOpacity={dark ? "0.34" : "0.26"} />
                <stop offset="100%" stopColor="#FFF4DF" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="login-sun-beam" x1="1" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={dark ? "#8FCDF3" : "#FFE6BC"} stopOpacity={dark ? "0.14" : "0.3"} />
                <stop offset="100%" stopColor={dark ? "#8FCDF3" : "#FFE6BC"} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Back wall & ceiling band */}
            <rect x="0" y="0" width="800" height="390" fill={wallFill} />
            <rect x="0" y="0" width="800" height="40" fill={dark ? "#0F1D34" : "#CEE5EE"} />
            <rect x="0" y="38" width="800" height="6" fill={trimFill} />

            {/* Recessed ceiling downlight dots */}
            {[80, 175, 270, 365, 460, 555, 650, 735].map((cx) => (
              <g key={cx}>
                <ellipse cx={cx} cy="19" rx="10" ry="3.5" fill={dark ? "#294670" : "#B6D2DE"} />
                <ellipse cx={cx} cy="19.5" rx="6" ry="2.2" fill={dark ? "#FFF2D6" : "#FFFFFF"} />
              </g>
            ))}

            {/* Boiserie wall frames */}
            <rect x="26" y="72" width="124" height="288" rx="2" fill="none" stroke={wallPanelStroke} strokeWidth="2.5" />
            <rect x="40" y="88" width="96" height="256" rx="2" fill="none" stroke={wallPanelStroke} strokeWidth="1.5" />

            <rect x="214" y="294" width="102" height="66" rx="2" fill="none" stroke={wallPanelStroke} strokeWidth="2" />
            <rect x="336" y="294" width="128" height="66" rx="2" fill="none" stroke={wallPanelStroke} strokeWidth="2" />
            <rect x="484" y="294" width="102" height="66" rx="2" fill="none" stroke={wallPanelStroke} strokeWidth="2" />

            {/* Floor, skirting & wool rug */}
            <rect x="0" y="378" width="800" height="12" fill={trimFill} />
            <rect x="0" y="390" width="800" height="110" fill={floorFill} />
            <polygon points="150,404 650,404 716,492 84,492" fill={rugBase} stroke={rugBorder} strokeWidth="6" />
            <polygon
              points="166,412 634,412 692,484 108,484"
              fill="none"
              stroke="#6FA8E8"
              strokeWidth="2"
              strokeOpacity="0.7"
            />

            {/* Panoramic multi-pane window (right bay) */}
            <rect x="614" y="74" width="166" height="248" fill="url(#login-win-sky)" />
            {/* Buildings seen outside window */}
            <rect x="622" y="156" width="52" height="166" fill={dark ? "#162A52" : "#F3EDE2"} />
            <path d="M674 322 V132 Q704 108 734 132 V322 Z" fill={dark ? "#20396A" : "#FFFFFF"} />
            <rect x="734" y="146" width="42" height="176" fill={dark ? "#182D56" : "#EAE4D8"} />

            {/* Building windows */}
            {[166, 206, 246].map((wy) => (
              <g key={wy}>
                <rect x="634" y={wy} width="12" height="24" rx="1.5" fill={dark ? "#FFCF87" : "#8FCDF3"} opacity={dark ? "0.9" : "0.75"} />
                <rect x="652" y={wy} width="12" height="24" rx="1.5" fill={dark ? "#243D6E" : "#8FCDF3"} opacity={dark ? "0.9" : "0.6"} />
                <rect x="688" y={wy - 12} width="12" height="24" rx="1.5" fill={dark ? "#FFD699" : "#6FA8E8"} opacity="0.8" />
                <rect x="708" y={wy - 12} width="12" height="24" rx="1.5" fill={dark ? "#243D6E" : "#6FA8E8"} opacity="0.65" />
                <rect x="744" y={wy - 4} width="12" height="24" rx="1.5" fill={dark ? "#FFCF87" : "#8FCDF3"} opacity="0.8" />
              </g>
            ))}

            {/* Window moon / stars at night */}
            {dark ? (
              <g>
                <circle cx="748" cy="100" r="11" fill="#F4F8FB" opacity="0.92" />
                <circle cx="646" cy="102" r="1.5" fill="#FFFFFF" opacity="0.8" />
                <circle cx="696" cy="92" r="1.5" fill="#CFEFF2" opacity="0.7" />
              </g>
            ) : null}

            {/* Window mullions & sill */}
            <rect x="614" y="74" width="166" height="248" fill="none" stroke={frameStroke} strokeWidth="6" />
            <line x1="669" y1="74" x2="669" y2="322" stroke={frameStroke} strokeWidth="5" />
            <line x1="725" y1="74" x2="725" y2="322" stroke={frameStroke} strokeWidth="5" />
            <line x1="614" y1="158" x2="780" y2="158" stroke={frameStroke} strokeWidth="4.5" />
            <line x1="614" y1="246" x2="780" y2="246" stroke={frameStroke} strokeWidth="4.5" />
            <rect x="606" y="320" width="182" height="10" rx="2" fill={trimFill} />

            {/* Soft window light wash across floor */}
            <polygon points="614,320 780,320 700,458 490,458" fill="url(#login-sun-beam)" />

            {/* Draped curtains flanking the central bay */}
            <g fill={curtainFill} stroke={wallPanelStroke} strokeWidth="1.5">
              <rect x="172" y="44" width="42" height="344" rx="3" />
              <line x1="184" y1="48" x2="184" y2="386" />
              <line x1="196" y1="48" x2="196" y2="386" />
              <line x1="206" y1="48" x2="206" y2="386" />

              <rect x="572" y="44" width="42" height="344" rx="3" />
              <line x1="584" y1="48" x2="584" y2="386" />
              <line x1="595" y1="48" x2="595" y2="386" />
              <line x1="605" y1="48" x2="605" y2="386" />
            </g>

            {/* Left two-tier garment rack */}
            <g>
              <line x1="36" y1="186" x2="162" y2="186" stroke={frameStroke} strokeWidth="4" />
              <line x1="36" y1="286" x2="162" y2="286" stroke={frameStroke} strokeWidth="3.5" />
              <line x1="38" y1="176" x2="38" y2="394" stroke={frameStroke} strokeWidth="4.5" />
              <line x1="160" y1="176" x2="160" y2="394" stroke={frameStroke} strokeWidth="4.5" />
              <line x1="28" y1="394" x2="170" y2="394" stroke={frameStroke} strokeWidth="4" strokeLinecap="round" />

              {/* Hanging tops on upper rail */}
              {[
                { x: 52, color: "#FFFFFF" },
                { x: 70, color: "#CFEFF2" },
                { x: 88, color: "#8FCDF3" },
                { x: 106, color: "#4169E1" },
                { x: 124, color: "#1D3557" },
                { x: 140, color: "#6FA8E8" },
              ].map((item) => (
                <g key={item.x}>
                  <path d={`M${item.x + 8} 186 v8`} stroke="#9EB2C0" strokeWidth="1.8" />
                  <rect
                    x={item.x}
                    y="194"
                    width="16"
                    height="62"
                    rx="4"
                    fill={item.color}
                    stroke={frameStroke}
                    strokeOpacity="0.18"
                    strokeWidth="1"
                  />
                </g>
              ))}

              {/* Folded / hanging trousers on lower rail */}
              {[
                { x: 54, color: "#1D3557" },
                { x: 76, color: "#D6CAB7" },
                { x: 98, color: "#3D4B5E" },
                { x: 120, color: "#6FA8E8" },
                { x: 140, color: "#1D3557" },
              ].map((item) => (
                <rect
                  key={item.x}
                  x={item.x}
                  y="290"
                  width="14"
                  height="72"
                  rx="2.5"
                  fill={item.color}
                  stroke={frameStroke}
                  strokeOpacity="0.18"
                  strokeWidth="1"
                />
              ))}
            </g>

            {/* Center floating shelves & handbags */}
            <g>
              {/* Top center shelf */}
              <rect x="330" y="138" width="140" height="7" rx="3" fill={shelfFill} />
              <rect x="352" y="114" width="24" height="24" rx="4" fill="#FFFFFF" stroke={frameStroke} strokeOpacity="0.2" />
              <path d="M358 114 c0-7 12-7 12 0" fill="none" stroke="#1D3557" strokeWidth="2" />
              <rect x="389" y="116" width="22" height="22" rx="11" fill="#1D3557" />
              <rect x="424" y="113" width="24" height="25" rx="4" fill="#4169E1" />
              <path d="M430 113 c0-7 12-7 12 0" fill="none" stroke="#1D3557" strokeWidth="2" />

              {/* Mid side shelves */}
              <rect x="234" y="186" width="76" height="6" rx="3" fill={shelfFill} />
              <rect x="248" y="176" width="28" height="10" rx="3" fill="#E6DCCB" />
              <rect x="248" y="166" width="28" height="10" rx="3" fill="#FFFFFF" />

              <rect x="490" y="186" width="76" height="6" rx="3" fill={shelfFill} />
              <rect x="504" y="164" width="22" height="22" rx="4" fill="#1D3557" />
              <rect x="536" y="170" width="12" height="16" rx="2" fill="#8FCDF3" opacity="0.85" />

              {/* Lower center shelf */}
              <rect x="330" y="232" width="140" height="7" rx="3" fill={shelfFill} />
              <rect x="348" y="220" width="32" height="12" rx="3" fill="#CFEFF2" />
              <path d="M394 232 h22 l-4-12 c-4 4-10 6-18 12Z" fill="#4169E1" />
              <rect x="428" y="220" width="30" height="12" rx="3" fill="#FFFFFF" stroke={frameStroke} strokeOpacity="0.16" />
            </g>

            {/* Right chrome rail in front of window */}
            <g>
              <line x1="636" y1="224" x2="764" y2="224" stroke="#9AA8B5" strokeWidth="3.5" />
              <line x1="640" y1="224" x2="640" y2="392" stroke="#9AA8B5" strokeWidth="3" />
              <line x1="760" y1="224" x2="760" y2="392" stroke="#9AA8B5" strokeWidth="3" />
              {[
                { x: 652, h: 98, color: "#4169E1" },
                { x: 672, h: 74, color: "#FFFFFF" },
                { x: 692, h: 106, color: "#8FCDF3" },
                { x: 712, h: 78, color: "#CFEFF2" },
                { x: 732, h: 94, color: "#6FA8E8" },
              ].map((item) => (
                <rect
                  key={item.x}
                  x={item.x}
                  y="230"
                  width="15"
                  height={item.h}
                  rx="4"
                  fill={item.color}
                  stroke={frameStroke}
                  strokeOpacity="0.16"
                  strokeWidth="1"
                />
              ))}
            </g>

            {/* Central glass display vitrine */}
            <g>
              <rect x="230" y="340" width="290" height="94" fill={vitrineGlass} stroke="#8DA0B0" strokeWidth="3" />
              <line x1="375" y1="340" x2="375" y2="434" stroke="#8DA0B0" strokeWidth="2.5" />
              <line x1="230" y1="386" x2="520" y2="386" stroke="#8DA0B0" strokeWidth="2.5" />

              {/* Folded knits inside vitrine */}
              <rect x="266" y="368" width="44" height="16" rx="4" fill="#1D3557" />
              <rect x="352" y="368" width="46" height="16" rx="4" fill="#4169E1" />
              <rect x="442" y="368" width="44" height="16" rx="4" fill="#6FA8E8" />
              <rect x="266" y="414" width="44" height="16" rx="4" fill="#FFFFFF" />
              <rect x="442" y="414" width="44" height="16" rx="4" fill="#8FCDF3" />
              <rect x="254" y="320" width="28" height="20" rx="4" fill="#FFFFFF" stroke={frameStroke} strokeOpacity="0.2" />
            </g>

            {/* Three Bell Pendant Lamps & Light Cones */}
            {[
              { x: 310, shade: "#1D3557" },
              { x: 400, shade: "#EEF4F6" },
              { x: 490, shade: "#AFC1CF" },
            ].map((lamp) => (
              <g key={lamp.x}>
                <polygon
                  points={`${lamp.x - 18},112 ${lamp.x + 18},112 ${lamp.x + 76},320 ${lamp.x - 76},320`}
                  fill="url(#login-lamp-cone)"
                />
                <line x1={lamp.x} y1="40" x2={lamp.x} y2="80" stroke={frameStroke} strokeWidth="2" />
                <path
                  d={`M${lamp.x - 10} 80 C${lamp.x - 20} 86, ${lamp.x - 24} 102, ${lamp.x - 24} 112 H${lamp.x + 24} C${lamp.x + 24} 102, ${lamp.x + 20} 86, ${lamp.x + 10} 80 Z`}
                  fill={lamp.shade}
                  stroke={frameStroke}
                  strokeOpacity="0.2"
                />
                <ellipse cx={lamp.x} cy="112" rx="22" ry="4.5" fill="#FFF7E8" />
              </g>
            ))}
          </svg>

          {/* Interactive 2D Virty mascot standing inside the boutique foreground */}
          <div className="pointer-events-none absolute bottom-3 right-4 z-10 flex flex-col items-end sm:bottom-5 sm:right-6">
            <div
              aria-live="polite"
              className={`mb-1.5 rounded-xl px-3.5 py-2 text-xs font-medium shadow-sm ring-1 transition-[transform,opacity] duration-300 ${
                happy ? "translate-y-0 opacity-100" : "translate-y-1 opacity-95"
              } ${dark ? "bg-navy text-white ring-white/15" : "bg-white text-navy ring-navy/10"}`}
            >
              {mascotLines[taps % mascotLines.length]}
            </div>

            <button
              type="button"
              onClick={greet}
              aria-label="Sapa Virty"
              className="pointer-events-auto relative aspect-[1851/1919] w-24 cursor-pointer rounded-2xl transition-transform active:scale-[0.97] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower sm:w-32"
            >
              <img
                src="/images/landing/vivi-base.webp"
                alt="Virty, maskot butik Virtualy"
                draggable={false}
                className="absolute inset-0 h-full w-full select-none drop-shadow-[0_10px_18px_rgba(29,53,87,0.22)]"
              />
              <img
                key={taps}
                src="/images/landing/vivi-wing.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className={`vivi-wing absolute inset-0 h-full w-full select-none ${
                  taps > 0 ? "vivi-wave" : ""
                }`}
              />
              <img
                src="/images/landing/vivi-smile.webp"
                alt=""
                aria-hidden="true"
                draggable={false}
                className={`absolute inset-0 h-full w-full select-none transition-opacity duration-150 ${
                  happy ? "opacity-100" : "opacity-0"
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Editorial 2D Hero Headline */}
      <div className="relative z-10 max-w-xl">
        <h1 className="font-display text-3xl font-semibold leading-[1.08] tracking-[-0.03em] sm:text-4xl xl:text-[2.75rem]">
          Ruang butik lokal, kini bisa dijelajahi dari layar.
        </h1>
        <p className={`mt-3 text-sm leading-6 sm:text-base ${dark ? "text-white/70" : "text-navy/75"}`}>
          Kelola koleksi pakaian tiga dimensi, tandai lokasi tokomu di peta, dan sapa pembeli bersama Virty.
        </p>
      </div>
    </section>
  );
}
