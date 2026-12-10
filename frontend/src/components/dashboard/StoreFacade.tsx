import { useId } from "react";

interface StoreFacadeProps {
  name: string;
  color: string;
  /** Warna produk yang terlihat dari etalase. Kosong berarti rak kosong. */
  garmentColors: readonly string[];
  className?: string;
}

/**
 * Ilustrasi fasad toko 16:9 untuk toko yang belum mengunggah foto.
 * Kanopi memakai warna toko, etalase memperlihatkan warna produk aslinya.
 */
export function StoreFacade({ name, color, garmentColors, className }: StoreFacadeProps) {
  const id = useId().replace(/:/g, "");
  const stripes = Array.from({ length: 12 }, (_, index) => index);
  const stripeWidth = 280 / 12;
  const garments = garmentColors.slice(0, 4);

  return (
    <svg
      viewBox="0 0 320 180"
      className={className}
      role="img"
      aria-label={`Tampak depan ${name}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#EEF3F1" />
          <stop offset="1" stopColor="#DCE4E1" />
        </linearGradient>
        <clipPath id={`${id}-window`}>
          <rect x="34" y="78" width="176" height="78" rx="2" />
        </clipPath>
      </defs>

      <rect width="320" height="180" fill="#EFE9DF" />
      <rect y="160" width="320" height="20" fill="#D9D1C3" />
      <rect y="158" width="320" height="2" fill="#C9C0B0" />

      <rect x="24" y="14" width="272" height="30" rx="2" fill="#FBF8F2" stroke="#D9D1C3" />
      <text
        x="160"
        y="34.5"
        textAnchor="middle"
        fontFamily="var(--font-bitter), Georgia, serif"
        fontSize="15"
        fontWeight="600"
        fill="#2A2621"
      >
        {name.length > 28 ? `${name.slice(0, 27)}…` : name}
      </text>

      <rect x="20" y="50" width="280" height="14" fill={color} />
      {stripes.map((index) => {
        const x = 20 + index * stripeWidth;
        const light = index % 2 === 0;
        return (
          <g key={index}>
            {light ? <rect x={x} y="50" width={stripeWidth} height="14" fill="#FBF8F2" opacity="0.85" /> : null}
            <path d={`M ${x} 64 q ${stripeWidth / 2} 9 ${stripeWidth} 0 z`} fill={light ? "#F3EEE5" : color} />
          </g>
        );
      })}

      <rect x="30" y="74" width="184" height="86" fill="#5A5148" />
      <rect x="34" y="78" width="176" height="78" rx="2" fill={`url(#${id}-glass)`} />
      <g clipPath={`url(#${id}-window)`}>
        <rect x="44" y="90" width="156" height="2" fill="#8C8273" />
        {garments.length > 0 ? (
          garments.map((garment, index) => {
            const x = 58 + index * 38;
            return (
              <g key={`${garment}-${index}`}>
                <path d={`M ${x + 11} 92 v 4`} stroke="#8C8273" strokeWidth="1.2" />
                <path
                  d={`M ${x} 100 l 6 -4 h 10 l 6 4 l -3 6 l -3 -1 v 32 h -16 v -32 l -3 1 z`}
                  fill={garment}
                  stroke="rgba(0,0,0,0.12)"
                  strokeWidth="0.8"
                />
              </g>
            );
          })
        ) : (
          <text
            x="122"
            y="126"
            textAnchor="middle"
            fontFamily="var(--font-jakarta), system-ui, sans-serif"
            fontSize="9"
            fill="#8C8273"
          >
            Rak masih kosong
          </text>
        )}
        <rect x="34" y="78" width="60" height="78" fill="#FFFFFF" opacity="0.18" transform="skewX(-18)" />
      </g>

      <rect x="228" y="74" width="62" height="86" fill="#5A5148" />
      <rect x="232" y="78" width="54" height="82" fill={color} />
      <rect x="238" y="84" width="42" height="40" rx="1" fill={`url(#${id}-glass)`} opacity="0.9" />
      <circle cx="278" cy="132" r="2" fill="#E7DCC6" />
      <rect x="244" y="136" width="30" height="12" rx="1" fill="#FBF8F2" />
      <text
        x="259"
        y="144.5"
        textAnchor="middle"
        fontFamily="var(--font-jakarta), system-ui, sans-serif"
        fontSize="6.5"
        fontWeight="600"
        fill="#2A2621"
      >
        Buka
      </text>
    </svg>
  );
}
