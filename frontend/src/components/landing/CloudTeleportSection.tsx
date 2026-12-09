"use client";

import dynamic from "next/dynamic";
import { memo, useCallback, useEffect, useId, useRef, useState } from "react";

const EmbeddedSimulation = dynamic(() => import("./EmbeddedSimulation"), {
  ssr: false,
});

type TeleportPhase = "idle" | "entering" | "active" | "exiting";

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

const CloudBank = memo(function CloudBank({
  dark,
  variant = "wide",
  className = "",
}: {
  dark: boolean;
  variant?: keyof typeof cloudShapes;
  className?: string;
}) {
  const topColor = dark ? "#a9b9ca" : "#ffffff";
  const midColor = dark ? "#607894" : "#e3eef2";
  const baseColor = dark ? "#263b58" : "#9db9c8";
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

export default function CloudTeleportSection({ dark }: { dark: boolean }) {
  const runwayRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [warpProgress, setWarpProgress] = useState(0);
  const [phase, setPhase] = useState<TeleportPhase>("idle");
  const [simMounted, setSimMounted] = useState(false);

  const phaseRef = useRef<TeleportPhase>("idle");
  const cooldownUntilRef = useRef(0);
  const preloadedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const scrollProgressRef = useRef(0);
  const warpFrameRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (warpFrameRef.current !== null) {
      window.cancelAnimationFrame(warpFrameRef.current);
      warpFrameRef.current = null;
    }
  }, []);

  const preloadSimulation = useCallback(() => {
    if (preloadedRef.current) return;
    preloadedRef.current = true;
    void import("./EmbeddedSimulation");
  }, []);

  const triggerTeleport = useCallback(
    () => {
      if (phaseRef.current !== "idle") return;
      preloadSimulation();
      phaseRef.current = "entering";
      setPhase("entering");
      clearTimers();

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const sweepDuration = reduced ? 120 : 1100;
      const startWarp = scrollProgressRef.current;
      setWarpProgress(startWarp);

      if (!reduced) {
        const start = performance.now();
        const step = (now: number) => {
          const k = Math.min(1, (now - start) / sweepDuration);
          // Ease into the flight and settle before the boutique is revealed.
          const cameraProgress = k * k * (3 - 2 * k);
          setWarpProgress(startWarp + (1 - startWarp) * cameraProgress);
          if (k < 1 && phaseRef.current === "entering") {
            warpFrameRef.current = window.requestAnimationFrame(step);
          } else {
            warpFrameRef.current = null;
          }
        };
        warpFrameRef.current = window.requestAnimationFrame(step);
      } else {
        setWarpProgress(1);
      }

      // Mount behind opaque cloud cover; the veil lifts only once the engine
      // reports its GPU warmup is done, so the first visible frame is smooth.
      const tMount = window.setTimeout(() => {
        setSimMounted(true);
      }, sweepDuration);

      // Safety net: never leave the user stuck behind the veil.
      const tRevealFallback = window.setTimeout(() => {
        if (phaseRef.current !== "entering") return;
        phaseRef.current = "active";
        setPhase("active");
      }, sweepDuration + (reduced ? 1500 : 8000));

      timersRef.current.push(tMount, tRevealFallback);
    },
    [clearTimers, preloadSimulation],
  );

  const handleSimReady = useCallback(() => {
    if (phaseRef.current !== "entering") return;
    phaseRef.current = "active";
    setPhase("active");
  }, []);

  const handleExit = useCallback(() => {
    if (phaseRef.current !== "active") return;
    clearTimers();
    phaseRef.current = "exiting";
    setPhase("exiting");
    cooldownUntilRef.current = performance.now() + 1450;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const tReset = window.setTimeout(() => {
      setSimMounted(false);
      setWarpProgress(0);
      setScrollProgress(0);
      const runway = runwayRef.current;
      if (runway) {
        const targetY = Math.max(0, runway.offsetTop - 80);
        window.scrollTo({ top: targetY, behavior: "instant" as ScrollBehavior });
      }
    }, reduced ? 80 : 850);

    const tDone = window.setTimeout(() => {
      phaseRef.current = "idle";
      setPhase("idle");
    }, reduced ? 160 : 1300);

    timersRef.current.push(tReset, tDone);
  }, [clearTimers]);

  // Lock body scroll while entering/active/exiting the fullscreen 3D simulation
  useEffect(() => {
    if (phase === "idle") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [phase]);

  // Preload simulation bundle when user scrolls near the cloud section
  useEffect(() => {
    const el = runwayRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          preloadSimulation();
          io.disconnect();
        }
      },
      { rootMargin: "500px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [preloadSimulation]);

  // Smooth scroll progress tracker for the cloud fly-through
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      if (phaseRef.current !== "idle") return;
      const el = runwayRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = -rect.top / scrollable;
      const clamped = Math.max(0, Math.min(1, raw));
      scrollProgressRef.current = clamped;
      setScrollProgress(clamped);

      if (clamped > 0.08) preloadSimulation();

      if (clamped >= 0.88 && performance.now() > cooldownUntilRef.current) {
        triggerTeleport();
      }
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [preloadSimulation, triggerTeleport]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  // Scroll progress plus the short automatic acceleration at the threshold.
  const p = Math.max(scrollProgress, warpProgress);
  const easedP = p * p * (3 - 2 * p);

  // Cloud parallax transforms (fly straight through the cloud banks)
  const farScale = 1 + easedP * 0.65;
  const farY = easedP * 48;

  const midScale = 1 + easedP * 1.35;
  const midSpread = easedP * 46; // percent outward
  const midY = easedP * 32;

  const foreScale = 1 + easedP * 2.25;
  const foreSpread = easedP * 68; // percent outward
  const foreY = easedP * 95;
  const foreOpacity = Math.max(0, 1 - Math.max(0, (easedP - 0.62) / 0.38));

  const contentOpacity = Math.max(0, 1 - easedP * 2.3);
  const contentBlur = Math.max(0, (easedP - 0.2) * 5);
  const foreBlur = Math.max(0, (easedP - 0.45) * 3.2);
  const vignetteOpacity = Math.max(0, (easedP - 0.12) / 0.88) * (dark ? 0.48 : 0.28);

  // One continuous curve prevents a brightness jump when the automatic flight starts.
  const veilProgress = Math.max(0, Math.min(1, (p - 0.66) / 0.34));
  const softenedVeil = veilProgress * veilProgress * (3 - 2 * veilProgress);
  const veilVisible = phase !== "idle" || veilProgress > 0.01;
  const veilOpacity = phase === "exiting" ? 1 : phase === "active" ? 0 : softenedVeil;
  const loaderProgress =
    phase === "entering"
      ? Math.max(0, Math.min(1, (warpProgress - scrollProgress) / Math.max(0.001, 1 - scrollProgress)))
      : 1;

  return (
    <>
      <section
        id="teleport-butik"
        ref={runwayRef}
        aria-label="Transisi menuju Butik Virtual 3D"
        className={`relative min-h-[210vh] w-full ${dark ? "text-white" : "text-navy"}`}
        // The opaque simulation covers this runway; pausing its paint and cloud
        // animations frees the GPU for the boutique. Layout/scroll are preserved.
        style={{ visibility: simMounted ? "hidden" : undefined }}
      >
        <div className="sticky top-0 h-[100dvh] w-full overflow-hidden">
          {/* Transparent atmosphere over the gradient shared with FAQ: no section seam. */}
          <div
            aria-hidden="true"
            className="absolute inset-0 transition-colors duration-700"
            style={{
              background: dark
                ? "radial-gradient(ellipse at 72% 10%, rgba(159, 190, 218, 0.13), transparent 40%), radial-gradient(ellipse at 50% 100%, rgba(39, 72, 120, 0.2), transparent 64%)"
                : "radial-gradient(ellipse at 72% 10%, rgba(255, 255, 255, 0.56), transparent 42%), radial-gradient(ellipse at 50% 100%, rgba(111, 168, 232, 0.13), transparent 64%)",
            }}
          />

          {/* Soft starlight dots in Dark Mode */}
          {dark && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-60"
              style={{
                backgroundImage:
                  "radial-gradient(1.5px 1.5px at 14% 22%, #fff, transparent), radial-gradient(1.5px 1.5px at 28% 14%, #CFEFF2, transparent), radial-gradient(2px 2px at 76% 18%, #fff, transparent), radial-gradient(1.5px 1.5px at 88% 30%, #8FCDF3, transparent), radial-gradient(1.5px 1.5px at 42% 28%, #fff, transparent), radial-gradient(1.5px 1.5px at 62% 12%, #CFEFF2, transparent)",
              }}
            />
          )}

          {/* Depth Layer 1: Far cloud sea */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[-4%] flex justify-center will-change-transform"
            style={{
              transform: `translate3d(0, ${farY}px, 0) scale(${farScale})`,
              opacity: dark ? 0.55 : 0.78,
            }}
          >
            <CloudBank dark={dark} variant="wide" className="w-[120vw] max-w-[1400px] min-w-[780px]" />
          </div>

          {/* Depth Layer 2: Midground parting cumulus clouds */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div
              className="absolute left-[-14%] top-[24%] w-[64vw] max-w-[680px] min-w-[340px] will-change-transform"
              style={{
                transform: `translate3d(-${midSpread}%, ${midY}px, 0) scale(${midScale})`,
                opacity: dark ? 0.8 : 0.92,
              }}
            >
              <div className="cloud-drift-left">
                <CloudBank dark={dark} variant="puffy" className="w-full" />
              </div>
            </div>

            <div
              className="absolute right-[-14%] top-[20%] w-[66vw] max-w-[700px] min-w-[340px] will-change-transform"
              style={{
                transform: `translate3d(${midSpread}%, ${midY * 0.8}px, 0) scale(${midScale})`,
                opacity: dark ? 0.8 : 0.92,
              }}
            >
              <div className="cloud-drift-right">
                <CloudBank dark={dark} variant="wispy" className="w-full" />
              </div>
            </div>
          </div>

          {/* Scroll is the only way in; keep just a quiet progress cue. */}
          <div
            className="absolute bottom-[7%] left-1/2 z-30 -translate-x-1/2 will-change-transform"
            style={{ opacity: contentOpacity, filter: `blur(${contentBlur}px)` }}
          >
            <div className="flex items-center gap-3">
              <span className={`text-xs font-medium ${dark ? "text-white/60" : "text-navy/60"}`}>
                Scroll ke bawah
              </span>
              <div
                className={`h-1.5 w-24 overflow-hidden rounded-full ${
                  dark ? "bg-white/15" : "bg-navy/15"
                }`}
              >
                <div
                  className={`h-full rounded-full ${dark ? "bg-sky" : "bg-primary"}`}
                  style={{ width: `${Math.round(p * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Depth Layer 3: Foreground rushing clouds */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
            style={{ opacity: foreOpacity }}
          >
            <div
              className="absolute bottom-[-12%] left-[-18%] w-[78vw] max-w-[820px] min-w-[400px] will-change-transform"
              style={{
                transform: `translate3d(-${foreSpread}%, ${foreY}px, 0) scale(${foreScale})`,
                filter: `blur(${foreBlur}px)`,
              }}
            >
              <CloudBank dark={dark} variant="puffy" className="w-full" />
            </div>

            <div
              className="absolute bottom-[-14%] right-[-18%] w-[80vw] max-w-[840px] min-w-[400px] will-change-transform"
              style={{
                transform: `translate3d(${foreSpread}%, ${foreY}px, 0) scale(${foreScale})`,
                filter: `blur(${foreBlur}px)`,
              }}
            >
              <CloudBank dark={dark} variant="puffy" className="w-full -scale-x-100" />
            </div>

            <div
              className="absolute left-1/2 top-[-12%] w-[72vw] max-w-[780px] min-w-[380px] -translate-x-1/2 will-change-transform"
              style={{
                transform: `translate3d(-50%, -${foreY * 0.9}px, 0) scale(${1 + easedP * 1.7})`,
                opacity: Math.min(0.95, 0.22 + easedP * 0.85),
                filter: `blur(${foreBlur * 0.65}px)`,
              }}
            >
              <CloudBank dark={dark} variant="wispy" className="w-full rotate-180" />
            </div>
          </div>

          {/* A restrained vignette adds depth without exposure flashes or speed lines. */}
          <div
            aria-hidden="true"
            className={`teleport-vignette pointer-events-none absolute inset-0 z-20 ${
              dark ? "teleport-vignette--dark" : ""
            }`}
            style={{ opacity: vignetteOpacity }}
          />
        </div>
      </section>

      {/* Fullscreen Embedded /simulation 3D Boutique UI */}
      {simMounted && (
        <div
          className="fixed inset-0 z-40 h-[100dvh] w-screen overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Simulasi Butik Virtual 3D Virtualy"
        >
          <EmbeddedSimulation onExit={handleExit} onReady={handleSimReady} />
        </div>
      )}

      {/* Muted cloud cover hides the scene swap without a full-screen white flash. */}
      <div
        aria-hidden={phase === "idle" || phase === "active"}
        className={`teleport-veil pointer-events-none fixed inset-0 z-50 motion-reduce:transition-none ${
          dark ? "teleport-veil--dark" : ""
        } ${
          phase === "active"
            ? "transition-opacity duration-[750ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            : phase === "exiting"
              ? "transition-opacity duration-[650ms] ease-in-out"
              : "transition-none"
        } ${veilVisible ? "" : "opacity-0"}`}
        style={{
          opacity: veilOpacity,
          background: dark
            ? "radial-gradient(ellipse at 50% 46%, #71869a 0%, #3c5570 48%, #172b46 100%)"
            : "radial-gradient(ellipse at 50% 46%, #dbe7ea 0%, #c4d6dc 48%, #8fabb9 100%)",
        }}
      >
        {phase !== "idle" && (
          <>
            <div aria-hidden="true" className="teleport-veil__vapor teleport-veil__vapor--one" />
            <div aria-hidden="true" className="teleport-veil__vapor teleport-veil__vapor--two" />
          </>
        )}
        {phase !== "idle" && (
          <div className="teleport-loader" role="status" aria-live="polite">
            <p className="teleport-loader__status">
              {phase === "exiting" ? "Kembali ke halaman utama" : "Memasuki Butik Virtual 3D"}
            </p>
            <div className="teleport-loader__track" aria-hidden="true">
              <div
                className="teleport-loader__progress"
                style={{ transform: `scaleX(${loaderProgress})` }}
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
