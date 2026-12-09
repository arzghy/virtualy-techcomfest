"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { createBoutiqueScene, ThemeMode } from "./boutique-scene";

function ThemeToggle({ mode, onToggle }: { mode: ThemeMode; onToggle: () => void }) {
  const dark = mode === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={dark}
      aria-label={dark ? "Ganti ke mode pagi" : "Ganti ke mode malam"}
      title={dark ? "Mode pagi" : "Mode malam"}
      className={`grid size-10 place-items-center rounded-full ring-1 backdrop-blur-md transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
        dark ? "bg-white/10 text-white ring-white/25 hover:bg-white/20" : "bg-white/60 text-navy ring-navy/15 hover:bg-white/85"
      }`}
    >
      {dark ? (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20 14.2A8 8 0 0 1 9.8 4 8 8 0 1 0 20 14.2Z" />
        </svg>
      )}
    </button>
  );
}

export default function Hero({ mode, onToggleMode }: { mode: ThemeMode; onToggleMode: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const sceneRef = useRef<ReturnType<typeof createBoutiqueScene> | undefined>(undefined);
  const modeRef = useRef(mode);
  const dark = mode === "dark";

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let scene: ReturnType<typeof createBoutiqueScene> | undefined;
    // Let the browser paint the header and shell before loading and compiling the 3D scene.
    const rafId = window.requestAnimationFrame(() => {
      void import("./boutique-scene")
        .then(({ createBoutiqueScene }) => {
          if (cancelled || !hostRef.current) return;
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          const initialTheme: ThemeMode =
            document.documentElement.dataset.theme === "dark" ? "dark" : modeRef.current;
          scene = createBoutiqueScene(hostRef.current, {
            reducedMotion,
            theme: initialTheme,
            onReady: () => {
              if (!cancelled) setReady(true);
            },
          });
          sceneRef.current = scene;
          if (modeRef.current !== initialTheme) {
            scene.setTheme(modeRef.current);
          }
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
  }, []);

  useEffect(() => {
    modeRef.current = mode;
    sceneRef.current?.setTheme(mode);
  }, [mode]);

  return (
    <section
      className={`relative isolate h-[100svh] min-h-[620px] w-full overflow-hidden transition-colors duration-700 ${dark ? "bg-night text-white" : "bg-ice text-navy"}`}
    >
      <div
        ref={hostRef}
        aria-hidden="true"
        className={`absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />
      {failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(120%_90%_at_70%_30%,var(--color-sky),var(--color-ice)_55%,var(--color-canvas))]"
        />
      )}

      <header className="relative z-10 flex items-center justify-between px-6 pt-6 md:px-12 lg:px-16">
        <Link
          href="/"
          aria-label="virtualy"
          className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower"
        >
          <span className="font-display text-[1.45rem] font-bold tracking-[-0.025em] text-white">
            virtualy<span className="inline-block scale-125 font-black text-sky">.</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <ThemeToggle mode={mode} onToggle={onToggleMode} />
          <Link
            href="/login"
            className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
              dark ? "text-white ring-white/25 hover:bg-white/15" : "bg-white/70 text-navy ring-navy/15 hover:bg-white/90"
            }`}
          >
            Masuk
          </Link>
        </div>
      </header>
    </section>
  );
}
