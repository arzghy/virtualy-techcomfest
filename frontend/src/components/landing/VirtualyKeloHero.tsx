/** Hero utama bergaya editorial atelier dengan splash tirai Royal Blue, latar 3D, dan transisi cakrawala. */
"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, MousePointer2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ThemeMode } from "./boutique-scene";
import VirtualyHeroBackground3D from "./VirtualyHeroBackground3D";
import AskVirty from "./AskVirty";
import VirtualySplashDoor from "./VirtualySplashDoor";

export default function VirtualyKeloHero({
  mode,
  motionReduced,
  skipSplash = false,
  isLoggedIn = false,
}: {
  mode: ThemeMode;
  motionReduced: boolean;
  skipSplash?: boolean;
  isLoggedIn?: boolean;
}) {
  const easeCurve = [0.23, 1, 0.32, 1] as const;
  const [ready, setReady] = useState(skipSplash);
  const [failed, setFailed] = useState(false);
  const [skip, setSkip] = useState(skipSplash);
  const [entered, setEntered] = useState(skipSplash);

  const revealing = ready || failed || skip;
  const heroActive = motionReduced || revealing;

  const finishOpening = useCallback(() => {
    setEntered(true);
  }, []);

  useEffect(() => {
    if (revealing) return;
    const cap = window.setTimeout(() => setSkip(true), 1100);
    return () => window.clearTimeout(cap);
  }, [revealing]);

  useEffect(() => {
    if (!revealing || entered) return;
    if (motionReduced) {
      finishOpening();
      return;
    }
    const timer = window.setTimeout(finishOpening, 1250);
    return () => window.clearTimeout(timer);
  }, [revealing, entered, motionReduced, finishOpening]);

  const dark = mode === "dark";

  return (
    <section
      aria-labelledby="virtualy-hero-heading"
      className={`relative flex min-h-[104svh] w-full flex-col overflow-hidden ${
        dark ? "bg-[#0b0d11]" : "bg-[#faf8f4]"
      }`}
    >
      <VirtualyHeroBackground3D
        mode={mode}
        motionReduced={motionReduced}
        onReady={() => setReady(true)}
        onError={() => setFailed(true)}
      />

      {/* Lapisan kontras radial lembut + bingkai lengkung atelier di atas ruang 3D */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background: dark
            ? "radial-gradient(ellipse 66% 54% at 50% 48%, rgba(10, 18, 34, 0.42) 0%, rgba(10, 18, 34, 0.16) 56%, transparent 100%)"
            : "radial-gradient(ellipse 66% 54% at 50% 48%, rgba(13, 24, 41, 0.30) 0%, rgba(13, 24, 41, 0.12) 56%, transparent 100%)",
        }}
      />

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 pb-24 pt-28 text-center sm:px-6 sm:pb-24 sm:pt-[136px]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center opacity-25"
        >
          <svg viewBox="0 0 640 420" fill="none" className="w-full max-w-[660px]">
            <path
              d="M72 406V220a248 248 0 0 1 496 0v186"
              stroke="#CFEFF2"
              strokeWidth="1.2"
              strokeDasharray="6 7"
            />
          </svg>
        </div>

        <div className="relative z-10 flex w-full max-w-4xl flex-col items-center">
          <motion.div
            initial={motionReduced ? false : { opacity: 0, y: 12 }}
            animate={heroActive ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.48, delay: motionReduced ? 0 : 0.28, ease: easeCurve }}
            className="mb-4 flex flex-col items-center gap-2.5"
          >
            <svg
              viewBox="0 0 88 46"
              fill="none"
              stroke="#8FCDF3"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="h-6 w-12 opacity-90"
            >
              <path d="M44 6c0-2.8 2.4-4.5 4.8-4.5 2.3 0 4.2 1.7 4.2 3.8 0 2.1-1.7 3.2-4.2 4.3L44 12" />
              <path d="M44 12 10 30c-3 1.6-2.2 5 1.2 5h65.6c3.4 0 4.2-3.4 1.2-5L44 12Z" />
            </svg>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#cfeff2]/90">
              Butik Virtual UMKM Indonesia
            </p>
          </motion.div>

          <motion.h1
            id="virtualy-hero-heading"
            initial={motionReduced ? false : { opacity: 0, y: 18 }}
            animate={heroActive ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
            transition={{ duration: 0.56, delay: motionReduced ? 0 : 0.34, ease: easeCurve }}
            className="mb-4 font-[family-name:var(--font-poppins)] text-[32px] font-semibold leading-[1.08] tracking-[-0.035em] text-white sm:mb-5 sm:text-5xl sm:leading-[1.05] md:text-6xl lg:text-[68px]"
            style={{ textShadow: "0 6px 24px rgba(10, 20, 38, 0.42)" }}
          >
            Brand Lokal Indonesia,
            <br />
            <span className="text-[#cfeff2]">Lebih Dekat Dijelajahi.</span>
          </motion.h1>

          <motion.p
            initial={motionReduced ? false : { opacity: 0, y: 14 }}
            animate={heroActive ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.52, delay: motionReduced ? 0 : 0.42, ease: easeCurve }}
            className="mb-7 max-w-[46ch] text-pretty text-[14.5px] leading-[1.65] text-white/90 sm:mb-9 sm:text-[17px]"
            style={{ textShadow: "0 2px 14px rgba(10, 20, 38, 0.42)" }}
          >
            Kenali identitas, koleksi, dan karakter brand fesyen UMKM lokal dalam ruang toko virtual
            3D sebelum berkunjung langsung.
          </motion.p>

          <motion.div
            initial={motionReduced ? false : { opacity: 0, y: 14 }}
            animate={heroActive ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.5, delay: motionReduced ? 0 : 0.5, ease: easeCurve }}
            className="flex flex-col items-center gap-4"
          >
            <div className="flex w-full max-w-[320px] flex-col items-center gap-3 sm:w-auto sm:max-w-none sm:flex-row">
              <a
                href="#teleport-toko"
                className="group inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-white px-8 py-3.5 text-[15px] font-semibold text-[#1d3557] shadow-[0_12px_28px_-8px_rgba(13,24,41,0.34)] transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-[#f4f7fb] hover:shadow-[0_16px_32px_-8px_rgba(13,24,41,0.44)] active:scale-[0.98] sm:w-auto"
              >
                <span>Jelajahi Toko Virtual</span>
                <ArrowRight
                  className="size-4 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>

              <Link
                href={isLoggedIn ? "/dashboard" : "/login?next=/dashboard"}
                className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full border border-white/30 bg-[#10131a]/30 px-7 py-3.5 text-[15px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-md transition-[transform,background-color,border-color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-white/55 hover:bg-white/15 active:scale-[0.98] sm:w-auto"
              >
                {isLoggedIn ? "Buka Dashboard Toko" : "Saya Pemilik Toko"}
              </Link>
            </div>

            <p
              className="mt-0.5 inline-flex items-center gap-1.5 text-[12px] font-medium tracking-[0.01em] text-white/80"
              style={{ textShadow: "0 1px 10px rgba(10, 20, 38, 0.45)" }}
            >
              <MousePointer2 className="size-3.5 text-[#8fcdf3]" aria-hidden="true" />
              <span>Gerakkan kursor di atas ruang 3D · Tanpa instal aplikasi</span>
            </p>
          </motion.div>
        </div>

        <motion.a
          href="#virty-intro"
          aria-label="Gulir ke perkenalan Virty"
          initial={motionReduced ? false : { opacity: 0 }}
          animate={heroActive ? { opacity: 1 } : { opacity: 0 }}
          transition={{ delay: motionReduced ? 0 : 0.66, duration: 0.55 }}
          className="absolute bottom-5 left-1/2 z-20 hidden -translate-x-1/2 flex-col items-center gap-2 text-white/70 transition-colors duration-150 hover:text-white sm:bottom-10 [@media(min-height:600px)]:flex"
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.26em]">Scroll</span>
          <span className="relative h-10 w-[1.5px] overflow-hidden rounded-full bg-white/20">
            <span className="hero-scroll-beam block h-4 w-full rounded-full bg-[#8fcdf3]" />
          </span>
        </motion.a>
      </div>

      {/* Lengkungan cakrawala halus di dasar Hero agar menyambung tanpa garis potong ke VirtyIntroduction */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-10">
        <div
          className="h-12 w-full"
          style={{
            background: dark
              ? "linear-gradient(to bottom, transparent, rgba(11, 13, 17, 0.55))"
              : "linear-gradient(to bottom, transparent, rgba(250, 248, 244, 0.45))",
          }}
        />
        <svg viewBox="0 0 1440 48" fill="none" className="-mb-px block h-9 w-full sm:h-12" preserveAspectRatio="none">
          <path d="M0 48V18c320 26 640-10 960 12 180 12 340 8 480-4v22H0Z" fill={dark ? "#0b0d11" : "#faf8f4"} />
        </svg>
      </div>

      {entered && (ready || failed) && <AskVirty reduced={motionReduced} />}

      {!entered && (
        <VirtualySplashDoor
          ready={ready}
          failed={failed}
          revealing={revealing}
          reducedMotion={motionReduced}
          onSkip={() => setSkip(true)}
          onFinish={finishOpening}
        />
      )}
    </section>
  );
}
