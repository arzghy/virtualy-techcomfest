/** Layar pembuka 3D Boutique Hero beserta tirai pintu toko dan integrasi scene WebGL. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/theme-provider";
import type { createBoutiqueScene, ThemeMode } from "./boutique-scene";
import HeroEditorialOverlay from "./HeroEditorialOverlay";
import LandingHeader, { LandingWordmark, type LandingNavId } from "./LandingHeader";

export type { LandingNavId };

const loadBoutique = () => import("./boutique-scene");
if (typeof window !== "undefined") void loadBoutique().catch(() => {});

export default function Hero({
  mode,
  onToggleMode,
  motionReduced,
  onToggleMotion,
  activeSection,
  simActive = false,
  onEnter,
}: {
  mode: ThemeMode;
  onToggleMode: () => void;
  motionReduced: boolean;
  onToggleMotion: () => void;
  activeSection: LandingNavId;
  simActive?: boolean;
  onEnter: () => void;
}) {
  const { mounted } = useTheme();
  const [entered, setEntered] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [skip, setSkip] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pastBoutique, setPastBoutique] = useState(false);

  const hostRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<ReturnType<typeof createBoutiqueScene> | undefined>(undefined);
  const modeRef = useRef(mode);
  const dark = mode === "dark";

  useEffect(() => {
    if (!heroRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setPastBoutique(!entry.isIntersecting && entry.boundingClientRect.bottom <= 88);
      },
      { threshold: [0, 0.15] },
    );
    observer.observe(heroRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !mounted) return;
    let cancelled = false;
    let scene: ReturnType<typeof createBoutiqueScene> | undefined;
    const rafId = window.requestAnimationFrame(() => {
      void loadBoutique()
        .then(({ createBoutiqueScene }) => {
          if (cancelled || !hostRef.current) return;
          const osReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          const initialTheme: ThemeMode =
            document.documentElement.dataset.theme === "dark" ? "dark" : modeRef.current;
          scene = createBoutiqueScene(hostRef.current, {
            reducedMotion: osReduced,
            theme: initialTheme,
            onError: () => {
              if (!cancelled) setFailed(true);
            },
            onReady: () => {
              if (!cancelled) setReady(true);
            },
          });
          sceneRef.current = scene;
          if (modeRef.current !== initialTheme) scene.setTheme(modeRef.current);
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      scene?.dispose();
      sceneRef.current = undefined;
    };
  }, [mounted]);

  useEffect(() => {
    modeRef.current = mode;
    sceneRef.current?.setTheme(mode);
  }, [mode]);

  const revealing = ready || failed || skip;

  useEffect(() => {
    if (ready || failed) return;
    const timer = window.setTimeout(() => setSlowLoad(true), 10000);
    return () => window.clearTimeout(timer);
  }, [ready, failed]);

  useEffect(() => {
    if (entered && ready) sceneRef.current?.startInteraction();
  }, [entered, ready]);

  const finishOpening = useCallback(() => {
    setEntered(true);
    onEnter();
  }, [onEnter]);

  useEffect(() => {
    if (!revealing || entered) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishOpening();
      return;
    }
    const timer = window.setTimeout(finishOpening, 1000);
    return () => window.clearTimeout(timer);
  }, [entered, revealing, finishOpening]);

  return (
    <>
      <section
        id="toko"
        ref={heroRef}
        aria-labelledby={entered ? "hero-heading" : undefined}
        className={`relative isolate h-[100svh] min-h-[580px] w-full overflow-hidden transition-colors duration-500 ${
          dark ? "bg-night text-white" : "bg-ice text-navy"
        }`}
      >
        <img
          src="/images/landing/boutique-entry.webp"
          alt=""
          fetchPriority="high"
          className={`absolute inset-0 size-full object-cover ${dark ? "brightness-50" : ""}`}
        />
        <div
          ref={hostRef}
          aria-hidden="true"
          className={`absolute inset-0 ${ready ? "opacity-100" : "opacity-0"}`}
        />
        <div aria-hidden="true" className="hero-editorial-scrim pointer-events-none absolute inset-0 z-10" />
        <div
          aria-hidden="true"
          className={`boutique-threshold z-10 ${dark ? "text-night" : "text-[#f8fcfd]"}`}
        />

        {entered && <HeroEditorialOverlay mode={mode} onToggleMode={onToggleMode} />}

        {!entered && (
          <div
            className="boutique-door"
            data-loading={!ready && !failed}
            data-opening={revealing}
            onTransitionEnd={(event) => {
              if (revealing && event.propertyName === "transform" && event.target === event.currentTarget) {
                finishOpening();
              }
            }}
          >
            <div className="boutique-door__sign">
              <p className="boutique-door__wordmark font-brand text-[clamp(4rem,11.8vw,9rem)] font-bold leading-none tracking-[-0.035em] text-white">
                <LandingWordmark dotClassName="text-[#8fcdf3]" />
              </p>
              <p className="mt-5 text-base sm:text-lg">Temukan brand lokal di sekitarmu.</p>
              <div className="boutique-door__status" role="status" aria-label="Membuka ruang toko virtual">
                <span aria-hidden="true">Buka pintu →</span>
                <span aria-hidden="true">Membuka pintu…</span>
              </div>
              {slowLoad && !revealing && (
                <button
                  type="button"
                  className="mx-auto mt-3 block min-h-[44px] px-4 underline"
                  onClick={() => setSkip(true)}
                >
                  Lanjut sambil memuat
                </button>
              )}
            </div>
          </div>
        )}

        {entered && failed && (
          <div className="pointer-events-auto absolute inset-x-6 bottom-12 z-20 mx-auto w-fit rounded-2xl bg-[#1d3557] px-6 py-4 text-center text-white shadow-lg">
            <p className="text-sm">Tampilan 3D belum tersedia di perangkat ini.</p>
            <a className="mt-1 inline-block text-sm font-semibold text-[#8fcdf3] underline" href="#virty">
              Kenalan dengan Virty
            </a>
          </div>
        )}
      </section>

      <LandingHeader
        visible={entered && !simActive}
        mode={mode}
        pastBoutique={pastBoutique}
        activeSection={activeSection}
        motionReduced={motionReduced}
        onToggleMode={onToggleMode}
        onToggleMotion={onToggleMotion}
      />
    </>
  );
}
