/** Bagian transisi awan parallax saat scroll: membuka view toko 3D langsung lalu lanjut ke footer. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CloudRunwayStage from "./CloudRunwayStage";
import { CloudTeleportVeil, type TeleportPhase } from "./CloudTeleportVeil";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export default function CloudTeleportSection({
  dark,
  onSimulationActiveChange,
  onInlineStageChange,
}: {
  dark: boolean;
  onSimulationActiveChange?: (active: boolean) => void;
  onInlineStageChange?: (active: boolean) => void;
}) {
  const runwayRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [exitProgress, setExitProgress] = useState(0);
  const [phase, setPhase] = useState<TeleportPhase>("idle");
  const [inlineSimMounted, setInlineSimMounted] = useState(false);
  const [inlineSimReady, setInlineSimReady] = useState(false);
  const [simMounted, setSimMounted] = useState(false);
  const [simReady, setSimReady] = useState(false);
  const [warpProgress, setWarpProgress] = useState(0);
  const [loaderProgress, setLoaderProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const reducedMotionRef = useRef(false);
  reducedMotionRef.current = reducedMotion;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(mq.matches || document.documentElement.dataset.motion === "reduced");
    };
    sync();
    mq.addEventListener("change", sync);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    return () => {
      mq.removeEventListener("change", sync);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = runwayRef.current;
    if (!el) return;
    const warmObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setInlineSimMounted(true);
      },
      { rootMargin: "700px 0px" },
    );
    warmObserver.observe(el);

    let raf = 0;
    const measure = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight);
      const next = clamp(-rect.top / total);
      const runwayExit = clamp((next - 0.78) / 0.2);
      const pastRunway = clamp((window.innerHeight - rect.bottom) / Math.max(1, window.innerHeight * 0.3));
      const nextExit = reducedMotionRef.current
        ? clamp((pastRunway - 0.1) / 0.45)
        : clamp(Math.max(runwayExit, pastRunway));
      setProgress((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
      setExitProgress((prev) => (Math.abs(prev - nextExit) > 0.002 ? nextExit : prev));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      warmObserver.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const scrollToOpenStore = useCallback(() => {
    const el = runwayRef.current;
    if (!el) return;
    const runwayTop = el.getBoundingClientRect().top + window.scrollY;
    const total = Math.max(1, el.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: runwayTop + total * 0.64,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [reducedMotion]);

  const scrollToFooter = useCallback(() => {
    const footer = document.getElementById("landing-footer");
    footer?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
  }, [reducedMotion]);

  const triggerTeleport = useCallback(() => {
    if (phase !== "idle") return;
    setPhase("entering");
    setSimMounted(true);
    setSimReady(false);
    setWarpProgress(0);
    setLoaderProgress(0.25);
    onSimulationActiveChange?.(true);
  }, [phase, onSimulationActiveChange]);

  const handleExit = useCallback(() => {
    setPhase("exiting");
    setLoaderProgress(1);
    onSimulationActiveChange?.(false);
  }, [onSimulationActiveChange]);

  useEffect(() => {
    if (phase !== "entering") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let raf = 0;
    const start = performance.now();
    const duration = reducedMotion ? 160 : 880;
    const step = (now: number) => {
      const t = clamp((now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setWarpProgress(eased);
      setLoaderProgress(0.25 + eased * 0.55);
      if (t < 1) {
        raf = window.requestAnimationFrame(step);
      } else if (simReady) {
        setLoaderProgress(1);
        setPhase("active");
      }
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.cancelAnimationFrame(raf);
    };
  }, [phase, simReady, reducedMotion]);

  useEffect(() => {
    if (phase === "entering" && simReady && warpProgress >= 0.99) {
      setLoaderProgress(1);
      setPhase("active");
    }
  }, [phase, simReady, warpProgress]);

  useEffect(() => {
    if (phase !== "active") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") handleExit();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, handleExit]);

  useEffect(() => {
    if (phase !== "exiting") return;
    const timer = window.setTimeout(() => {
      setSimMounted(false);
      setSimReady(false);
      setPhase("idle");
      setWarpProgress(0);
      setLoaderProgress(0);
    }, reducedMotion ? 120 : 400);
    return () => window.clearTimeout(timer);
  }, [phase, reducedMotion]);

  const easedProgress = 1 - Math.pow(1 - progress, 2.2);
  const portalOpen = reducedMotion ? 1 : clamp((easedProgress - 0.28) / 0.42);
  const inlineOpen = portalOpen > 0.85 && exitProgress < 0.22 && phase === "idle";

  useEffect(() => {
    onInlineStageChange?.(inlineOpen);
  }, [inlineOpen, onInlineStageChange]);

  const veilOpacity =
    phase === "idle"
      ? 0
      : phase === "entering"
        ? Math.min(1, warpProgress * 1.15)
        : phase === "active"
          ? 0
          : 0.96;

  return (
    <section id="teleport-toko" aria-labelledby="teleport-title" className="relative">
      <div
        ref={runwayRef}
        className={`relative ${reducedMotion ? "h-auto min-h-[100dvh]" : "h-[290svh] min-h-[1840px]"}`}
      >
        <CloudRunwayStage
          dark={dark}
          phase={phase}
          progress={progress}
          exitProgress={exitProgress}
          easedProgress={reducedMotion ? 1 : easedProgress}
          warpProgress={warpProgress}
          reducedMotion={reducedMotion}
          inlineSimMounted={inlineSimMounted}
          inlineSimReady={inlineSimReady}
          onInlineSimReady={() => setInlineSimReady(true)}
          onInlineSimExit={scrollToFooter}
          onTriggerTeleport={triggerTeleport}
          onScrollToStore={scrollToOpenStore}
        />
      </div>

      <CloudTeleportVeil
        dark={dark}
        phase={phase}
        simMounted={simMounted}
        veilOpacity={veilOpacity}
        loaderProgress={loaderProgress}
        onReady={() => setSimReady(true)}
        onExit={handleExit}
      />
    </section>
  );
}
