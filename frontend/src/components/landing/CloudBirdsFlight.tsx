// Kawanan 6 burung langit biasa dengan kepakan scroll kontinu tanpa lompatan sudut atau keyframe.
"use client";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

const FLOCK = [
  { id: "lead", x: 0, y: -6, width: 58, speed: 1.0, drift: 94, phase: 0, opacity: 0.92 },
  { id: "left-inner", x: -58, y: 15, width: 46, speed: 1.12, drift: 66, phase: 0.9, opacity: 0.84 },
  { id: "right-inner", x: 60, y: 11, width: 48, speed: 0.94, drift: 114, phase: 1.8, opacity: 0.85 },
  { id: "left-far", x: -110, y: 34, width: 38, speed: 1.2, drift: 50, phase: 2.7, opacity: 0.72 },
  { id: "right-far", x: 112, y: 28, width: 40, speed: 0.88, drift: 128, phase: 3.5, opacity: 0.74 },
  { id: "trail", x: -14, y: 42, width: 32, speed: 1.28, drift: 54, phase: 4.4, opacity: 0.64 },
] as const;

export function CloudBirdsFlight({
  dark,
  easedProgress,
  reducedMotion,
}: {
  dark: boolean;
  easedProgress: number;
  reducedMotion: boolean;
}) {
  const baseT = reducedMotion ? 0 : clamp(easedProgress / 0.48);
  const groupOpacity = reducedMotion
    ? 0
    : clamp(1 - (easedProgress - 0.34) / 0.16);

  if (groupOpacity <= 0.01) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-[64%] z-[25] flex -translate-y-1/2 justify-center sm:top-[61%] lg:top-[58%]"
      style={{ opacity: groupOpacity }}
    >
      <div className="relative h-28 w-72">
        {FLOCK.map((bird) => {
          const t = clamp(baseT * bird.speed);
          const tx = bird.x + Math.sin(t * Math.PI) * bird.drift;
          const ty = bird.y - t * 390;
          const scale = 1 - t * 0.42;
          const bank = -2 - Math.sin(t * Math.PI) * 12;
          const flapBlend = clamp(t / 0.08);
          const wingScaleY =
            1 - flapBlend + flapBlend * (0.24 + 0.76 * Math.cos(t * Math.PI * 7 + bird.phase));

          return (
            <div
              key={bird.id}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 will-change-transform"
              style={{
                opacity: bird.opacity,
                transform: `translate3d(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px), 0) scale(${scale.toFixed(3)}) rotate(${bank.toFixed(1)}deg)`,
              }}
            >
              <svg
                viewBox="0 0 64 36"
                width={bird.width}
                className={`h-auto overflow-visible ${t === 0 ? "cloud-bird-idle" : ""}`}
                style={{
                  color: dark ? "#CFEFF2" : "#1D3557",
                  animationDelay: `${Math.round(bird.phase * 220)}ms`,
                }}
              >
                <g
                  className="cloud-bird-wings"
                  style={{ transform: `scaleY(${wingScaleY.toFixed(3)})` }}
                >
                  <path
                    fill="currentColor"
                    d="M32 22 C24 9 11 7 2 13 C12 15 22 18 32 24 C42 18 52 15 62 13 C53 7 40 9 32 22 Z"
                  />
                  <ellipse cx="32" cy="23" rx="4.2" ry="2.2" fill="currentColor" />
                </g>
              </svg>
            </div>
          );
        })}
      </div>
    </div>
  );
}
