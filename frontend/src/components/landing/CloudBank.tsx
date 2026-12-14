/** Komponen SVG awan berlapis (wide, puffy, wispy) untuk latar efek Cloud Teleport. */
"use client";

import { memo, useId } from "react";

const cloudShapes = {
  wide: {
    viewBox: "0 0 920 300",
    path: "M16 286c-12 0-16-10-16-24 0-36 27-64 63-67 12-46 54-80 106-80 23 0 44 7 62 19 25-54 81-91 146-91 58 0 109 30 137 74 22-21 53-34 87-34 55 0 102 35 117 83 14-8 31-13 49-13 55 0 99 39 102 89 22 4 38 18 38 35 0 6-4 9-12 9H16Z",
    lobes: [
      { cx: 154, cy: 142, rx: 130, ry: 102 },
      { cx: 350, cy: 92, rx: 176, ry: 126 },
      { cx: 548, cy: 132, rx: 150, ry: 112 },
      { cx: 737, cy: 184, rx: 128, ry: 82 },
    ],
  },
  puffy: {
    viewBox: "0 0 560 280",
    path: "M58 242c-32 0-52-22-52-50 0-26 19-48 45-51 6-41 42-73 86-73 18 0 34 5 48 14 21-40 63-68 113-68 65 0 119 47 128 109 8-3 18-5 27-5 47 0 85 35 85 78 0 26-19 46-47 46H58Z",
    lobes: [
      { cx: 122, cy: 142, rx: 106, ry: 98 },
      { cx: 283, cy: 92, rx: 156, ry: 128 },
      { cx: 427, cy: 151, rx: 115, ry: 98 },
    ],
  },
  wispy: {
    viewBox: "0 0 640 220",
    path: "M36 186c-22 0-36-14-36-33 0-18 14-33 34-35 9-28 36-48 69-48 16 0 31 5 44 13 21-38 64-63 114-63 45 0 85 21 109 53 14-9 32-15 51-15 47 0 86 33 93 75 6-2 13-3 20-3 33 0 58 20 58 45 0 6-4 11-11 11H36Z",
    lobes: [
      { cx: 109, cy: 126, rx: 116, ry: 76 },
      { cx: 273, cy: 76, rx: 148, ry: 96 },
      { cx: 433, cy: 113, rx: 138, ry: 82 },
      { cx: 553, cy: 149, rx: 82, ry: 55 },
    ],
  },
};

export const CloudBank = memo(function CloudBank({
  dark,
  variant = "wide",
  className = "",
}: {
  dark: boolean;
  variant?: keyof typeof cloudShapes;
  className?: string;
}) {
  const topColor = dark ? "#b6c8dc" : "#ffffff";
  const midColor = dark ? "#647e9c" : "#eaf5fc";
  const baseColor = dark ? "#243a59" : "#b5d8ef";
  const id = useId();
  const volumeId = `${id}-volume`;
  const lightId = `${id}-light`;
  const shadeId = `${id}-shade`;
  const clipId = `${id}-clip`;
  const shape = cloudShapes[variant];

  return (
    <svg viewBox={shape.viewBox} className={className} aria-hidden="true">
      <defs>
        <clipPath id={clipId}>
          <path d={shape.path} />
        </clipPath>
        <radialGradient id={volumeId} cx="37%" cy="13%" r="91%" fx="30%" fy="5%">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="48%" stopColor={midColor} />
          <stop offset="100%" stopColor={baseColor} />
        </radialGradient>
        <radialGradient id={lightId} cx="36%" cy="27%" r="68%" fx="30%" fy="18%">
          <stop offset="0%" stopColor={dark ? "#d4dfe9" : "#ffffff"} stopOpacity={dark ? "0.48" : "0.88"} />
          <stop offset="48%" stopColor={topColor} stopOpacity={dark ? "0.2" : "0.42"} />
          <stop offset="100%" stopColor={topColor} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={baseColor} stopOpacity="0" />
          <stop offset="100%" stopColor={baseColor} stopOpacity={dark ? "0.62" : "0.42"} />
        </linearGradient>
      </defs>
      <path d={shape.path} transform="translate(0 5)" fill={baseColor} opacity="0.24" />
      <g clipPath={`url(#${clipId})`} opacity={variant === "wispy" ? "0.82" : "1"}>
        <rect width="100%" height="100%" fill={`url(#${volumeId})`} />
        {shape.lobes.map((lobe) => (
          <ellipse
            key={`${lobe.cx}-${lobe.cy}`}
            cx={lobe.cx}
            cy={lobe.cy}
            rx={lobe.rx}
            ry={lobe.ry}
            fill={`url(#${lightId})`}
          />
        ))}
        <ellipse cx="50%" cy="106%" rx="72%" ry="60%" fill={`url(#${shadeId})`} />
      </g>
      <path
        d={shape.path}
        fill="none"
        stroke={topColor}
        strokeOpacity={dark ? "0.08" : "0.2"}
        strokeWidth="1.2"
      />
    </svg>
  );
});
