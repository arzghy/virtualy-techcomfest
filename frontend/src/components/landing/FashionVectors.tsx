/** Ilustrasi vektor editorial fesyen lokal (garis tunggal konsisten, tanpa 3D dekoratif). */
export function GarmentTagVector({ className = "size-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M24 6v7" />
      <path d="M14 15.5 24 11l10 4.5v23a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 14 38.5v-23Z" />
      <circle cx="24" cy="18.5" r="2.2" />
      <path d="M19 26.5h10M19 31.5h7" opacity="0.72" />
    </svg>
  );
}

export function AtelierSilhouetteVector({ className = "w-full h-auto" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 260"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {/* Gantungan butik minimalis */}
      <path d="M110 20c0-6 5-10 10-10s9 4 9 8.5c0 4-3.5 6.5-8 8.5l-11 4.5" />
      <path d="M110 31.5 52 60c-4 2-4 7 0 9h116c4-2 4-7 0-9l-58-28.5Z" opacity="0.55" />
      {/* Siluet luaran & kerah tailored */}
      <path d="M62 69 44 128l18 8 10-38v126h76V98l10 38 18-8-18-59" />
      <path d="M88 69 110 118l22-49" />
      <path d="M110 118v106" strokeDasharray="4 5" opacity="0.5" />
      {/* Garis ukur pola jahit */}
      <path d="M36 224h148" opacity="0.28" />
      <path d="M78 164h20M122 164h20" opacity="0.6" />
      <circle cx="110" cy="146" r="2" fill="currentColor" />
      <circle cx="110" cy="176" r="2" fill="currentColor" />
    </svg>
  );
}

export function BoutiqueArchVector({ className = "size-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M9 40V22a15 15 0 0 1 30 0v18" />
      <path d="M5 40h38" />
      <path d="M18 40V26a6 6 0 0 1 12 0v14" opacity="0.7" />
      <path d="M24 12v3M16 15l2 2M32 15l-2 2" opacity="0.55" />
    </svg>
  );
}

export function FittingMirrorVector({ className = "size-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <rect x="12" y="6" width="24" height="34" rx="12" />
      <path d="M18 17l6-6M18 25l12-12" opacity="0.55" />
      <path d="M9 42h30" />
    </svg>
  );
}

export function StitchDividerVector({ className = "w-full h-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      aria-hidden="true"
      className={className}
      preserveAspectRatio="none"
    >
      <line x1="0" y1="6" x2="480" y2="6" strokeDasharray="6 6" opacity="0.35" />
    </svg>
  );
}
