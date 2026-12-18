/** Paviliun Royal Blue bagian Alur 4 langkah terkunci scroll (01 → 02 → 03 → 04) sebelum ke etalase. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { JOURNEY_STEPS, JourneyStepCard } from "./JourneyStepCard";
import { WordReveal } from "./WordReveal";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export default function JourneySection({
  dark,
  motionReduced,
}: {
  dark: boolean;
  motionReduced: boolean;
}) {
  const runwayRef = useRef<HTMLElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    if (motionReduced) {
      setScrollProgress(1);
      return;
    }

    const el = runwayRef.current;
    if (!el) return;

    let raf = 0;
    const measure = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.offsetHeight - window.innerHeight);
      const next = clamp(-rect.top / total);
      const stepIndex = next < 0.16 ? 0 : next < 0.44 ? 1 : next < 0.72 ? 2 : 3;

      setScrollProgress((prev) => (Math.abs(prev - next) > 0.002 ? next : prev));
      setActiveStep((prev) => (prev !== stepIndex ? stepIndex : prev));
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [motionReduced]);

  const scrollToStep = useCallback(
    (index: number) => {
      if (motionReduced) {
        setActiveStep(index);
        return;
      }
      const el = runwayRef.current;
      if (!el) return;
      const runwayTop = el.getBoundingClientRect().top + window.scrollY;
      const total = Math.max(1, el.offsetHeight - window.innerHeight);
      const targetRatios = [0.04, 0.28, 0.56, 0.86];
      const targetRatio = targetRatios[index] ?? 0;
      window.scrollTo({
        top: runwayTop + total * clamp(targetRatio),
        behavior: "smooth",
      });
    },
    [motionReduced],
  );

  const barScale = motionReduced
    ? (activeStep + 1) / JOURNEY_STEPS.length
    : clamp(0.14 + scrollProgress * 0.86);

  return (
    <section
      id="journey"
      ref={runwayRef}
      aria-labelledby="journey-heading"
      className={`relative transition-colors duration-300 ${
        dark ? "atelier-paper--dark text-white" : "atelier-paper text-[#1d3557]"
      } ${motionReduced ? "h-auto py-8 sm:py-12" : "h-[calc(100dvh+480px)]"}`}
    >
      <div
        className={
          motionReduced
            ? "mx-auto max-w-[1440px] px-2 sm:px-4 lg:px-6"
            : "sticky top-0 mx-auto flex min-h-[100dvh] max-w-[1440px] flex-col justify-center px-2 pb-4 pt-[max(4.5rem,env(safe-area-inset-top))] sm:px-4 sm:py-12 lg:px-6"
        }
      >
        <div
          className={`atelier-pavilion relative overflow-hidden rounded-[28px] px-5 py-7 text-white shadow-[0_28px_70px_-24px_rgba(29,53,87,0.34)] sm:rounded-[38px] sm:px-10 sm:py-10 lg:rounded-[44px] lg:px-14 lg:py-12 ${
            dark ? "atelier-pavilion--dark" : ""
          }`}
        >
          <div aria-hidden="true" className="atelier-aurora pointer-events-none absolute -inset-12" />

          {/* Ornamen lengkung butik & gantungan tipis ala splash screen */}
          <svg
            viewBox="0 0 180 120"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute right-6 top-5 hidden w-36 opacity-[0.14] lg:block"
          >
            <path d="M90 14c0-5 4-8 8-8s7 3 7 6.5c0 3.5-3 5.5-7 7.5L90 24" stroke="#CFEFF2" strokeWidth="2" strokeLinecap="round" />
            <path d="M90 24 30 56c-5 2.5-3.5 8 2 8h116c5.5 0 7-5.5 2-8L90 24Z" stroke="#CFEFF2" strokeWidth="2" strokeLinejoin="round" />
            <path d="M18 106V76a72 72 0 0 1 144 0v30" stroke="#8FCDF3" strokeWidth="1.6" strokeDasharray="5 6" />
          </svg>

          <div className="relative z-10 grid gap-4 lg:grid-cols-12 lg:items-end lg:gap-12">
            <h2
              id="journey-heading"
              className="text-[24px] font-bold leading-[1.18] tracking-[-0.025em] text-white sm:text-[40px] lg:col-span-7 lg:text-[44px]"
            >
              <WordReveal lines={["Cari toko. Coba gaya.", "Ambil langsung."]} />
            </h2>
            <p className="max-w-[440px] text-[13px] leading-[1.6] text-[#dceefc] sm:text-[15px] sm:leading-[1.65] lg:col-span-5 lg:justify-self-end">
              Empat langkah ringkas, dari menemukan toko fesyen UMKM terdekat di peta hingga membawa
              pulang pilihanmu langsung di lokasi.
            </p>
          </div>

          <div className="relative z-10 mt-5 sm:mt-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium">
              <div className="flex items-center gap-1.5">
                {JOURNEY_STEPS.map((step, index) => {
                  const active = index === activeStep;
                  const unlocked = motionReduced || index <= activeStep;
                  return (
                    <button
                      key={step.num}
                      type="button"
                      onClick={() => scrollToStep(index)}
                      aria-label={`Langkah ${step.num}: ${step.title}`}
                      className={`min-h-[30px] rounded-full px-3 py-0.5 tabular-nums transition-colors duration-150 sm:min-h-0 sm:px-2.5 ${
                        active
                          ? dark
                            ? "bg-[#8fcdf3] text-[#0c172b]"
                            : "bg-white text-[#1d3557]"
                          : unlocked
                            ? "bg-white/20 text-white hover:bg-white/30"
                            : "bg-white/10 text-white/55 hover:text-white/85"
                      }`}
                    >
                      {step.num}
                    </button>
                  );
                })}
              </div>

              {!motionReduced && (
                <span className="text-[#dceefc]">
                  {activeStep < JOURNEY_STEPS.length - 1
                    ? "Gulir untuk membuka langkah berikutnya ↓"
                    : "Semua langkah terbuka, lanjut gulir ↓"}
                </span>
              )}
            </div>

            <div aria-hidden="true" className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-white/20">
              <div
                className={`h-full w-full origin-left rounded-full will-change-transform ${
                  dark ? "bg-[#8fcdf3]" : "bg-white"
                }`}
                style={{ transform: `scaleX(${barScale.toFixed(4)})` }}
              />
            </div>
          </div>

          <div className="relative z-10 mt-4 grid grid-cols-1 gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4 lg:gap-5">
            {JOURNEY_STEPS.map((step, index) => (
              <JourneyStepCard
                key={step.num}
                step={step}
                index={index}
                activeStep={activeStep}
                dark={dark}
                motionReduced={motionReduced}
                onSelectStep={scrollToStep}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
