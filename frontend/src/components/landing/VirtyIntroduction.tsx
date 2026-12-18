// Seksi perkenalan editorial 3-kolom Virty dengan sayap lookbook, balon blur-mask, dan tab GPU.
"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { VirtyLeftFlank, VirtyRightFlank } from "./VirtyEditorialFlanks";
import { VirtyGreeting, type VirtyPose } from "./VirtyGreeting";
import { VIRTY_GREETING_LINES, VIRTY_STORY_TABS } from "./virty-demo-reply";

export function VirtyIntroduction({ dark }: { dark: boolean }) {
  const [isNear, setIsNear] = useState(false);
  const [greetIndex, setGreetIndex] = useState(-1);
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [tabIndex, setTabIndex] = useState(0);
  const [tabPose, setTabPose] = useState<VirtyPose | null>(null);
  const reducedMotion = useReducedMotion();

  const hideBubbleTimerRef = useRef<number | null>(null);
  const clearPoseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hideBubbleTimerRef.current !== null) window.clearTimeout(hideBubbleTimerRef.current);
      if (clearPoseTimerRef.current !== null) window.clearTimeout(clearPoseTimerRef.current);
    };
  }, []);

  const scheduleBubbleHide = useCallback((delayMs: number) => {
    if (hideBubbleTimerRef.current !== null) window.clearTimeout(hideBubbleTimerRef.current);
    hideBubbleTimerRef.current = window.setTimeout(() => {
      setBubbleVisible(false);
      hideBubbleTimerRef.current = null;
    }, delayMs);
  }, []);

  const handleProximityChange = useCallback(
    (near: boolean) => {
      setIsNear(near);
      if (near) {
        setTabPose(null);
        setGreetIndex((prev) => (prev < 0 ? 0 : prev));
        setBubbleVisible(true);
        if (hideBubbleTimerRef.current !== null) {
          window.clearTimeout(hideBubbleTimerRef.current);
          hideBubbleTimerRef.current = null;
        }
      } else {
        scheduleBubbleHide(900);
      }
    },
    [scheduleBubbleHide],
  );

  const handleGreet = useCallback(() => {
    setTabPose(null);
    setGreetIndex((prev) => (prev + 1) % VIRTY_GREETING_LINES.length);
    setBubbleVisible(true);
    if (!isNear) scheduleBubbleHide(3200);
  }, [isNear, scheduleBubbleHide]);

  const handleTabClick = (idx: number) => {
    setTabIndex(idx);
    setTabPose(VIRTY_STORY_TABS[idx].pose);
    if (clearPoseTimerRef.current !== null) window.clearTimeout(clearPoseTimerRef.current);
    clearPoseTimerRef.current = window.setTimeout(() => {
      setTabPose(null);
      clearPoseTimerRef.current = null;
    }, 1800);
  };

  const activeTab = VIRTY_STORY_TABS[tabIndex];
  const bubbleText = VIRTY_GREETING_LINES[Math.max(0, greetIndex)];
  const uiEase = [0.23, 1, 0.32, 1] as const;

  return (
    <section
      id="virty-intro"
      aria-labelledby="virty-intro-heading"
      className={`relative z-10 mx-auto max-w-[1320px] px-6 pb-16 pt-16 sm:px-12 sm:pt-20 lg:px-16 lg:pb-24 lg:pt-24 ${
        dark ? "text-white" : "text-[#1d3557]"
      }`}
    >
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-8">
        <VirtyLeftFlank dark={dark} activeTab={tabIndex} />

        <div className="flex min-w-0 flex-col items-center text-center lg:col-span-6">
          <div className="flex min-h-[46px] w-full max-w-[340px] items-end justify-center">
            <AnimatePresence mode="wait">
              {bubbleVisible && (
                <motion.div
                  key={bubbleText}
                  role="status"
                  aria-live="polite"
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.94, y: 6, filter: "blur(2px)" }
                  }
                  animate={
                    reducedMotion
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
                  }
                  exit={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.96, y: 4, filter: "blur(2px)" }
                  }
                  transition={{ duration: reducedMotion ? 0.14 : 0.22, ease: uiEase }}
                  className={`origin-bottom rounded-full border px-4 py-1.5 text-[12px] font-medium shadow-sm backdrop-blur-md [overflow-wrap:anywhere] ${
                    dark
                      ? "border-white/15 bg-[#1a202c]/90 text-[#8fcdf3]"
                      : "border-[#d7e6ec] bg-white/95 text-[#1d3557]"
                  }`}
                >
                  {bubbleText}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="relative mt-2 flex items-center justify-center">
            <svg
              viewBox="0 0 220 220"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)] opacity-35"
            >
              <path
                d="M36 184V98a74 74 0 0 1 148 0v86"
                stroke={dark ? "#8fcdf3" : "#6fa8e8"}
                strokeWidth="1.4"
                strokeDasharray="4 6"
              />
              <line x1="22" y1="184" x2="198" y2="184" stroke={dark ? "#8fcdf3" : "#4169e1"} strokeOpacity="0.45" strokeWidth="1.3" />
            </svg>
            <VirtyGreeting
              className="!w-44 sm:!w-52"
              forcedPose={tabPose}
              onGreet={handleGreet}
              onProximityChange={handleProximityChange}
            />
          </div>

          <p
            className={`mt-3 text-[11.5px] tracking-[0.02em] opacity-55 ${
              dark ? "text-[#b8c9da]" : "text-[#485c73]"
            }`}
          >
            Dekatkan kursor atau ketuk untuk menyapa
          </p>

          <h2
            id="virty-intro-heading"
            className="mt-7 font-[family-name:var(--font-poppins)] text-[36px] font-medium leading-[1.14] tracking-[-0.025em] sm:text-[50px]"
          >
            Hi, Namaku{" "}
            <span className={dark ? "font-medium text-[#8fcdf3]" : "font-medium text-[#4169e1]"}>
              Virty
            </span>
            .
          </h2>

          <p
            className={`mt-4 max-w-[44ch] text-pretty text-[15px] leading-[1.75] [overflow-wrap:anywhere] sm:text-[16.5px] ${
              dark ? "text-[#b8c9da]" : "text-[#485c73]"
            }`}
          >
            Burung bersyal biru yang selalu siap menyambutmu, membawa hangatnya suasana butik lokal
            langsung ke layarmu.
          </p>

          <div
            role="tablist"
            aria-label="Detail karakter Virty"
            className={`relative mt-8 grid w-full max-w-[330px] grid-cols-3 border-b ${
              dark ? "border-white/10" : "border-[#1d3557]/10"
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -bottom-px left-0 h-[2px] w-1/3 rounded-full ${
                reducedMotion ? "" : "transition-transform duration-200"
              } ${dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"}`}
              style={{
                transform: `translateX(${tabIndex * 100}%)`,
                transitionTimingFunction: "cubic-bezier(0.23, 1, 0.32, 1)",
              }}
            />
            {VIRTY_STORY_TABS.map((tab, idx) => {
              const active = idx === tabIndex;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabClick(idx)}
                  className={`min-h-[44px] whitespace-nowrap px-2 text-[13px] font-semibold transition-colors duration-150 active:scale-[0.97] ${
                    active
                      ? dark
                        ? "text-[#8fcdf3]"
                        : "text-[#4169e1]"
                      : dark
                        ? "text-[#b8c9da]/70 hover:text-white"
                        : "text-[#485c73] hover:text-[#1d3557]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex min-h-[52px] w-full max-w-[44ch] items-start justify-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={activeTab.id}
                initial={
                  reducedMotion ? { opacity: 0 } : { opacity: 0, filter: "blur(2px)", y: 4 }
                }
                animate={
                  reducedMotion ? { opacity: 1 } : { opacity: 1, filter: "blur(0px)", y: 0 }
                }
                exit={
                  reducedMotion ? { opacity: 0 } : { opacity: 0, filter: "blur(2px)", y: -3 }
                }
                transition={{ duration: reducedMotion ? 0.14 : 0.2, ease: uiEase }}
                className={`text-pretty text-[13.5px] leading-[1.65] [overflow-wrap:anywhere] ${
                  dark ? "text-[#b8c9da]" : "text-[#485c73]"
                }`}
              >
                {activeTab.note}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        <VirtyRightFlank
          dark={dark}
          activeTab={tabIndex}
          onSelectPose={handleTabClick}
          onGreet={handleGreet}
        />
      </div>
    </section>
  );
}
