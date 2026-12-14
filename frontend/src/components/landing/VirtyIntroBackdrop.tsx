// Latar ilustrasi 2D halaman butik lokal dan cakrawala trotoar di belakang perkenalan Virty.
"use client";

export function VirtyIntroBackdrop({ dark }: { dark: boolean }) {
  const facadeFill = dark ? "#14223d" : "#ffffff";
  const facadeAlt = dark ? "#18294a" : "#f4f8fc";
  const strokeInk = dark ? "#8fcdf3" : "#6fa8e8";
  const deepInk = dark ? "#0c172b" : "#1d3557";
  const glassFill = dark ? "#fdecc8" : "#eaf6fb";
  const skyLine = dark ? "#192d52" : "#dcecf8";
  const basePaper = dark ? "#0b0d11" : "#faf8f4";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none opacity-45 lg:opacity-95"
    >
      <svg
        viewBox="0 0 1440 520"
        fill="none"
        preserveAspectRatio="xMidYMax slice"
        className="block h-full w-full"
      >
        <defs>
          <linearGradient id="virtyPlinthFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={dark ? "#16284a" : "#cfeff2"} stopOpacity={dark ? 0.45 : 0.6} />
            <stop offset="100%" stopColor={basePaper} stopOpacity="0" />
          </linearGradient>
          <radialGradient id="virtyLampGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={dark ? "#fdecc8" : "#cfeff2"} stopOpacity="0.7" />
            <stop offset="100%" stopColor={dark ? "#fdecc8" : "#cfeff2"} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Lapisan 1: Langit pagi berawan & burung / malam berbulan & bintang */}
        {dark ? (
          <g fill="#cfeff2" opacity="0.75">
            <path d="M164 78a14 14 0 1 0 18 18 11 11 0 1 1-18-18Z" fill="#fdecc8" />
            <circle cx="268" cy="96" r="1.8" />
            <circle cx="342" cy="64" r="1.5" />
            <circle cx="1116" cy="74" r="1.8" />
            <circle cx="1218" cy="54" r="2" />
            <circle cx="1320" cy="88" r="1.5" />
          </g>
        ) : (
          <g>
            <g className="atelier-float" opacity="0.78" fill="#ffffff">
              <path d="M98 116h112a16 16 0 0 0-11-27 22 22 0 0 0-43-5 19 19 0 0 0-32 7 14 14 0 0 0-26 25Z" />
              <path d="M1194 98h118a17 17 0 0 0-12-28 24 24 0 0 0-46-6 20 20 0 0 0-34 8 15 15 0 0 0-26 26Z" />
            </g>
            <g stroke="#6fa8e8" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
              <path d="M312 108q5-5 10 0q5-5 10 0" />
              <path d="M338 122q4-4 8 0q4-4 8 0" />
              <path d="M1086 112q5-5 10 0q5-5 10 0" />
            </g>
          </g>
        )}

        {/* Lapisan 2: Siluet atap jauh di sisi kiri & kanan saja agar tengah tetap lega */}
        <path
          d="M0 476V312h74v-28h88v28h104v-34h78v198H0Zm1096 0V324h82v-30h98v30h86v-26h78v178h-344Z"
          fill={skyLine}
          opacity="0.52"
        />

        {/* Lapisan 3: Fasad butik kiri (etalase rak koleksi + papan nama gantung) */}
        <g>
          <rect x="24" y="196" width="248" height="280" rx="10" fill={facadeFill} stroke={strokeInk} strokeOpacity="0.45" strokeWidth="1.5" />
          <path d="M16 196h264l-12-22H28l-12 22Z" fill={dark ? "#1f3562" : "#4169e1"} />
          {/* Tenda bergaris Royal & Sky Blue */}
          <path d="M44 226h156l-8 22H36l8-22Z" fill="#ffffff" stroke={strokeInk} strokeOpacity="0.3" strokeWidth="1" />
          <path d="M64 226h22l-5 22H59l5-22Zm44 0h22l-5 22h-22l5-22Zm44 0h22l-5 22h-22l5-22Z" fill="#4169e1" fillOpacity="0.88" />
          {/* Etalase kaca + 2 siluet pakaian */}
          <path d="M52 476V294a48 48 0 0 1 96 0v182H52Z" fill={glassFill} fillOpacity={dark ? 0.85 : 0.92} stroke={strokeInk} strokeWidth="1.8" />
          <line x1="68" y1="306" x2="132" y2="306" stroke={deepInk} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M76 308h20l4 38H72l4-38Z" fill="#4169e1" />
          <path d="M104 308h20l3 46h-26l3-46Z" fill="#8fcdf3" />
          {/* Pintu samping butik */}
          <path d="M174 476V334a30 30 0 0 1 60 0v142h-60Z" fill={facadeAlt} stroke={strokeInk} strokeOpacity="0.55" strokeWidth="1.6" />
          <path d="M184 476V338a20 20 0 0 1 40 0v138h-40Z" fill={glassFill} fillOpacity="0.72" />
          <circle cx="218" cy="408" r="2.5" fill="#4169e1" />
          {/* Papan nama gantung */}
          <line x1="272" y1="212" x2="306" y2="212" stroke={strokeInk} strokeWidth="2" strokeLinecap="round" />
          <g className="atelier-float">
            <line x1="292" y1="212" x2="292" y2="226" stroke={strokeInk} strokeWidth="1.6" />
            <rect x="276" y="226" width="32" height="26" rx="7" fill={facadeFill} stroke="#4169e1" strokeWidth="1.6" />
            <path d="M292 233a2.2 2.2 0 0 1 2.2 2.2c0 1.1-2.2 2-2.2 2l-9.5 6.5h19l-9.5-6.5" stroke="#4169e1" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        </g>

        {/* Lapisan 4: Studio atelier kanan (tenda, cermin fitting tinggi, lampu & tanaman) */}
        <g>
          <circle cx="1136" cy="316" r="34" fill="url(#virtyLampGlow)" />
          <line x1="1136" y1="322" x2="1136" y2="476" stroke={strokeInk} strokeWidth="2.4" />
          <circle cx="1136" cy="316" r="6" fill="#ffffff" stroke="#4169e1" strokeWidth="1.8" />

          <rect x="1166" y="208" width="250" height="268" rx="10" fill={facadeFill} stroke={strokeInk} strokeOpacity="0.45" strokeWidth="1.5" />
          <rect x="1202" y="176" width="144" height="32" rx="4" fill={facadeAlt} stroke={strokeInk} strokeOpacity="0.4" strokeWidth="1.4" />
          <line x1="1194" y1="176" x2="1354" y2="176" stroke="#4169e1" strokeWidth="3" strokeLinecap="round" />
          {/* Tenda kanan */}
          <path d="M1190 232h166l-8 22h-166l8-22Z" fill="#ffffff" stroke={strokeInk} strokeOpacity="0.3" strokeWidth="1" />
          <path d="M1214 232h24l-5 22h-24l5-22Zm48 0h24l-5 22h-24l5-22Zm48 0h24l-5 22h-24l5-22Z" fill="#4169e1" fillOpacity="0.88" />
          {/* Cermin tinggi fitting + rak pakaian lipat */}
          <path d="M1194 476V312a30 30 0 0 1 60 0v164h-60Z" fill={glassFill} fillOpacity={dark ? 0.85 : 0.94} stroke={strokeInk} strokeWidth="1.8" />
          <path d="M1206 336l24-24m-24 40l28-28" stroke="#ffffff" strokeOpacity="0.85" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="1274" y="286" width="112" height="66" rx="10" fill={glassFill} fillOpacity={dark ? 0.82 : 0.9} stroke={strokeInk} strokeWidth="1.6" />
          <rect x="1290" y="314" width="32" height="14" rx="3" fill="#4169e1" />
          <rect x="1328" y="318" width="34" height="10" rx="3" fill="#8fcdf3" />
          {/* Tanaman hias sudut */}
          <path d="M1370 452h26l-4 24h-18l-4-24Z" fill={deepInk} />
          <path d="M1383 452c-12-14-10-32 0-36 10 4 12 22 0 36Z" fill="#8fcdf3" />
        </g>

        {/* Lapisan 5: Trotoar halaman rata yang menyatu halus ke JourneySection tanpa garis bergelombang */}
        <line x1="0" y1="476" x2="1440" y2="476" stroke={strokeInk} strokeOpacity="0.42" strokeWidth="1.6" />
        <rect x="0" y="476" width="1440" height="44" fill="url(#virtyPlinthFade)" />
      </svg>
    </div>
  );
}
