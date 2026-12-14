"use client";

import Link from "next/link";
import { useTheme } from "@/components/theme-provider";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { useCallback, useEffect, useRef, useState } from "react";
import type { createBoutiqueScene, ThemeMode } from "./boutique-scene";

const loadBoutique = () => import("./boutique-scene");
// Fetch the engine while React hydrates the entrance.
if (typeof window !== "undefined") void loadBoutique().catch(() => {});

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

function Wordmark() {
  return <>virtualy<span className="inline-block scale-125 font-black text-sky">.</span></>;
}

export default function Hero({ mode, onToggleMode, onEnter }: {
  mode: ThemeMode;
  onToggleMode: () => void;
  onEnter: () => void;
}) {
  const { mounted } = useTheme();
  const [entered, setEntered] = useState(false);
  const [slowLoad, setSlowLoad] = useState(false);
  const [skip, setSkip] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const heroRef = useRef<HTMLElement>(null);
  const [pastBoutique, setPastBoutique] = useState(false);
  // Pengunjung yang sudah masuk langsung diarahkan ke peta, bukan ke halaman masuk.
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    let active = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (active) setSignedIn(Boolean(data.session));
      })
      .catch(() => {
        // Tanpa sesi, tombol tetap "Masuk".
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!heroRef.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setPastBoutique(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });
    observer.observe(heroRef.current);
    return () => observer.disconnect();
  }, []);
  const [failed, setFailed] = useState(false);
  const sceneRef = useRef<ReturnType<typeof createBoutiqueScene> | undefined>(undefined);
  const modeRef = useRef(mode);
  const dark = mode === "dark";

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !mounted) return;
    let cancelled = false;
    let scene: ReturnType<typeof createBoutiqueScene> | undefined;
    // Let the browser paint the header and shell before loading and compiling the 3D scene.
    const rafId = window.requestAnimationFrame(() => {
      void loadBoutique()
        .then(({ createBoutiqueScene }) => {
          if (cancelled || !hostRef.current) return;
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          const initialTheme: ThemeMode =
            document.documentElement.dataset.theme === "dark" ? "dark" : modeRef.current;
          scene = createBoutiqueScene(hostRef.current, {
            reducedMotion,
            theme: initialTheme,
            onError: () => { if (!cancelled) setFailed(true); },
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
    // Some browsers cancel animationend when the tab or motion preference changes.
    const timer = window.setTimeout(finishOpening, 1000);
    return () => window.clearTimeout(timer);
  }, [entered, revealing, finishOpening]);

  return (
    <>
    <section id="butik" ref={heroRef}
      className={`relative isolate h-[100svh] min-h-[320px] w-full overflow-hidden transition-colors duration-700 ${dark ? "bg-night text-white" : "bg-ice text-navy"}`}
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
        className={`absolute inset-0 ${
          ready ? "opacity-100" : "opacity-0"
        }`}
      />
      <div aria-hidden="true" className={`boutique-threshold ${dark ? "text-night" : "text-[#f8fcfd]"}`} />
      {!entered && (
        <div
          className="boutique-door"
          data-loading={!ready && !failed}
          data-opening={revealing}
          onTransitionEnd={(event) => {
            if (revealing && event.propertyName === "transform" && event.target === event.currentTarget) finishOpening();
          }}
        >
          <div className="boutique-door__sign">
            <h1 className="font-brand text-[clamp(4rem,11.8vw,9rem)] font-bold leading-none tracking-[-0.035em]">
              <Wordmark />
            </h1>
            <p className="mt-5 text-base sm:text-lg">Temukan brand lokal di sekitarmu.</p>
            <div className="boutique-door__status" role="status" aria-label="Membuka pintu butik">
              <span aria-hidden="true">Buka pintu →</span>
              <span aria-hidden="true">Membuka pintu…</span>
            </div>
            {slowLoad && !revealing && (
              <button type="button" className="mx-auto mt-3 block underline" onClick={() => setSkip(true)}>
                Lanjut sambil memuat
              </button>
            )}
          </div>
        </div>
      )}
      {entered && failed && (
        <div className="absolute inset-x-6 bottom-10 mx-auto w-fit rounded-2xl bg-navy px-6 py-4 text-center text-white">
          <p>Tampilan 3D belum tersedia di perangkat ini.</p>
          <a className="underline" href="#mascot-title">Kenalan dengan Virty</a>
        </div>
      )}
    </section>
    <header hidden={!entered} className={`pointer-events-none fixed inset-x-0 top-0 z-40 ${dark ? "text-white" : "text-navy"}`}>
      <div className="relative isolate flex items-center justify-end gap-3 px-4 py-3 sm:gap-6 md:px-12 lg:px-16">
      <div aria-hidden="true" data-visible={pastBoutique} className={`boutique-nav absolute inset-0 -z-10 ${dark ? "bg-night" : "bg-[#f8fcfd]"}`} />
      <nav aria-label="Navigasi utama" inert={!pastBoutique}
      data-visible={entered && pastBoutique}
      className="boutique-nav pointer-events-auto flex flex-1 items-center gap-3 sm:gap-6">
      <a href="#butik" aria-label="Virtualy, kembali ke butik" className="me-auto font-brand text-xl font-bold sm:text-2xl"><Wordmark /></a>
      <a href="#fitur" className="text-sm font-medium hover:underline">Jelajahi</a>
      <a href="#faq" className="text-sm font-medium hover:underline">FAQ</a>
      </nav>
        <div className="pointer-events-auto flex items-center gap-3">
          <ThemeToggle mode={mode} onToggle={onToggleMode} />
          <Link
            href={signedIn ? "/dashboard" : "/login"}
            className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
              dark ? "text-white ring-white/25 hover:bg-white/15" : "bg-white/70 text-navy ring-navy/15 hover:bg-white/90"
            }`}
          >
            {signedIn ? "Buka peta" : "Masuk"}
          </Link>
        </div>
      </div>
    </header>
    </>
  );
}
