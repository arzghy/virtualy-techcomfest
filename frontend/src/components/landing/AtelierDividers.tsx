// Pembatas ilustratif seamless antarbagian: tenda butik, gelombang cermin, atap kota, awan, dan kanopi FAQ.
"use client";

export function AtelierAwningDivider({ dark }: { dark: boolean }) {
  const stroke = dark ? "#8fcdf3" : "#4169e1";
  const scallop = dark ? "#162646" : "#dfeefa";
  const stripe = dark ? "#1f3562" : "#8fcdf3";

  return (
    <div aria-hidden="true" className={`overflow-hidden ${dark ? "atelier-paper--dark" : "atelier-paper"}`}>
      <svg viewBox="0 0 1440 52" fill="none" className="-mb-px block h-10 w-full sm:h-12" preserveAspectRatio="none">
        <rect x="0" y="6" width="1440" height="5" fill={stroke} fillOpacity={dark ? 0.25 : 0.14} />
        <path
          d="M0 11h1440v20c-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0-36 11-72 11-108 0V11Z"
          fill={scallop}
          fillOpacity={dark ? 0.85 : 0.78}
        />
        <path
          d="M108 11h108v20c-36 11-72 11-108 0V11Zm216 0h108v20c-36 11-72 11-108 0V11Zm216 0h108v20c-36 11-72 11-108 0V11Zm216 0h108v20c-36 11-72 11-108 0V11Zm216 0h108v20c-36 11-72 11-108 0V11Zm216 0h108v20c-36 11-72 11-108 0V11Z"
          fill={stripe}
          fillOpacity={dark ? 0.52 : 0.34}
        />
        <line x1="0" y1="11" x2="1440" y2="11" stroke={stroke} strokeOpacity="0.32" strokeWidth="1.4" strokeDasharray="6 6" />
      </svg>
    </div>
  );
}

export function AtelierStitchDivider({ dark }: { dark: boolean }) {
  const stroke = dark ? "#8fcdf3" : "#4169e1";
  const nextSky = dark ? "#0f1625" : "#eef6fc";
  const crestFill = dark ? "#14223f" : "#ffffff";

  return (
    <div aria-hidden="true" className={dark ? "atelier-paper--dark" : "atelier-paper"}>
      <svg viewBox="0 0 1440 66" fill="none" className="-mb-px block h-14 w-full sm:h-16" preserveAspectRatio="none">
        <path d="M0 66V36Q360 12 720 34T1440 32V66H0Z" fill={nextSky} />
        <path d="M0 36Q360 12 720 34T1440 32" stroke={stroke} strokeOpacity="0.28" strokeWidth="1.4" strokeDasharray="6 6" />
        <path d="M702 46V28a18 18 0 0 1 36 0v18h-36Z" fill={crestFill} stroke={stroke} strokeOpacity="0.5" strokeWidth="1.6" />
        <circle cx="720" cy="27" r="4.5" stroke={stroke} strokeOpacity="0.75" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

export function AtelierSkylineDivider({ dark }: { dark: boolean }) {
  const line = dark ? "#8fcdf3" : "#4169e1";
  const winGlow = dark ? "#fdecc8" : "#ffffff";
  const roofTop = dark ? "#162a4f" : "#4169e1";
  const paperBase = dark ? "#0b0d11" : "#faf8f4";

  return (
    <div aria-hidden="true" className={dark ? "atelier-paper--dark" : "atelier-paper"}>
      <svg viewBox="0 0 1440 64" fill="none" className="-mb-px block h-12 w-full sm:h-14" preserveAspectRatio="none">
        <defs>
          <linearGradient id="skylineRoofFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={roofTop} stopOpacity={dark ? 0.34 : 0.16} />
            <stop offset="100%" stopColor={paperBase} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 64V38h128V22h74v16h156V18h96l16-11 16 11h148v20h134V20h92v18h186V26h78v12h152V22h84v16h80v26H0Z"
          fill="url(#skylineRoofFade)"
        />
        <path
          d="M0 38h128V22h74v16h156V18h96l16-11 16 11h148v20h134V20h92v18h186V26h78v12h152V22h84v16h80"
          stroke={line}
          strokeOpacity="0.34"
          strokeWidth="1.4"
        />
        <g fill={winGlow} fillOpacity={dark ? 0.45 : 0.72}>
          <rect x="466" y="25" width="8" height="10" rx="2" />
          <rect x="160" y="30" width="8" height="8" rx="1.5" />
          <rect x="1308" y="29" width="8" height="9" rx="1.5" />
        </g>
      </svg>
    </div>
  );
}

export function AtelierCloudHorizonDivider({ dark }: { dark: boolean }) {
  const nextSky = dark ? "#0f1625" : "#eef6fc";
  const stroke = dark ? "#8fcdf3" : "#4169e1";

  return (
    <div aria-hidden="true" className={dark ? "atelier-paper--dark" : "atelier-paper"}>
      <svg viewBox="0 0 1440 76" fill="none" className="-mb-px block h-16 w-full sm:h-[76px]" preserveAspectRatio="none">
        <path
          d="M0 76V54c46-14 104-12 148 4 38-18 98-16 138 4 50-22 118-20 164 2 48-16 110-12 148 4 58-24 134-22 186 4 54-18 118-14 158 2 50-22 122-20 170 4 46-16 106-14 144 2 48-20 116-18 162 2l22 2v18H0Z"
          fill={nextSky}
        />
        <g stroke={stroke} strokeOpacity="0.58" strokeWidth="1.6" strokeLinecap="round">
          <path d="M294 21q6-6 12 0q6-6 12 0" />
          <path d="M1118 18q5-5 10 0q5-5 10 0" />
        </g>
      </svg>
    </div>
  );
}

export function AtelierFaqCanopyDivider({ dark }: { dark: boolean }) {
  const stroke = dark ? "#8fcdf3" : "#4169e1";
  const mistTone = dark ? "#162646" : "#dceefc";

  return (
    <div aria-hidden="true" className={dark ? "bg-[#0b0d11]" : "bg-[#faf8f4]"}>
      <svg viewBox="0 0 1440 72" fill="none" className="-my-px block h-14 w-full sm:h-[72px]" preserveAspectRatio="none">
        <defs>
          <linearGradient id="faqMistRibbon" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={mistTone} stopOpacity="0" />
            <stop offset="50%" stopColor={mistTone} stopOpacity={dark ? 0.55 : 0.65} />
            <stop offset="100%" stopColor={mistTone} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 14c240 28 480-12 720 12 240 24 480-14 720 8v28c-240-20-480 18-720-6C480 32 240 68 0 42V14Z" fill="url(#faqMistRibbon)" />
        <path d="M0 36c240 26 480-14 720 10 240 24 480-16 720 6" stroke={stroke} strokeOpacity="0.22" strokeWidth="1.3" strokeDasharray="5 6" />
      </svg>
    </div>
  );
}
