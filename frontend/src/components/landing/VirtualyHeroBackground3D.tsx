/** Latar belakang butik virtual 3D interaktif dengan efek kedalaman scroll & transisi Pagi/Malam. */
"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/theme-provider";
import type { createBoutiqueScene, ThemeMode } from "./boutique-scene";

const loadBoutique = () => import("./boutique-scene");
if (typeof window !== "undefined") void loadBoutique().catch(() => {});

export default function VirtualyHeroBackground3D({
  mode,
  motionReduced,
  onReady,
  onError,
}: {
  mode: ThemeMode;
  motionReduced: boolean;
  onReady?: () => void;
  onError?: () => void;
}) {
  const { mounted } = useTheme();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ReturnType<typeof createBoutiqueScene> | undefined>(undefined);
  const modeRef = useRef(mode);
  const readyCbRef = useRef(onReady);
  const errorCbRef = useRef(onError);
  readyCbRef.current = onReady;
  errorCbRef.current = onError;
  const dark = mode === "dark";

  const { scrollYProgress } = useScroll({
    target: wrapRef,
    offset: ["start start", "end start"],
  });

  const depthScale = useTransform(scrollYProgress, [0, 1], motionReduced ? [1, 1] : [1, 1.07]);
  const depthY = useTransform(scrollYProgress, [0, 1], motionReduced ? ["0%", "0%"] : ["0%", "8%"]);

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
          const initialTheme = modeRef.current;
          scene = createBoutiqueScene(hostRef.current, {
            reducedMotion: osReduced,
            theme: initialTheme,
            onError: () => {
              if (!cancelled) {
                setFailed(true);
                errorCbRef.current?.();
              }
            },
            onReady: () => {
              if (cancelled) return;
              setReady(true);
              scene?.startInteraction();
              readyCbRef.current?.();
            },
          });
          sceneRef.current = scene;
          if (modeRef.current !== initialTheme) scene.setTheme(modeRef.current);
        })
        .catch(() => {
          if (!cancelled) {
            setFailed(true);
            errorCbRef.current?.();
          }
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

  return (
    <div ref={wrapRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <motion.div style={{ scale: depthScale, y: depthY }} className="relative size-full will-change-transform">
        <img
          src="/images/landing/boutique-entry.webp"
          alt=""
          fetchPriority="high"
          className={`absolute inset-0 size-full object-cover transition-[filter] duration-500 ${
            dark ? "brightness-[0.6] contrast-[1.06]" : "brightness-[0.94]"
          }`}
        />
        <div
          ref={hostRef}
          className={`absolute inset-0 transition-opacity duration-700 ${
            ready && !failed ? "opacity-100" : "opacity-0"
          }`}
        />
      </motion.div>

      {/* Scrim editorial agar tipografi putih tetap tajam dan luruh halus ke kanvas ivory di bawah */}
      <div
        className={`absolute inset-0 z-[1] transition-colors duration-500 ${
          dark
            ? "bg-gradient-to-b from-[#0b0d11]/60 via-[#0b0d11]/30 to-[#0d1016]"
            : "bg-gradient-to-b from-[#1d3557]/30 via-transparent to-transparent"
        }`}
      />
      <div
        className="absolute inset-0 z-[1]"
        style={{
          background:
            "radial-gradient(62% 52% at 50% 46%, rgba(13, 24, 41, 0.42) 0%, rgba(13, 24, 41, 0.14) 68%, transparent 100%)",
        }}
      />
      {!dark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-28 bg-gradient-to-b from-transparent via-[#faf8f4]/75 to-[#faf8f4]"
        />
      )}
    </div>
  );
}
