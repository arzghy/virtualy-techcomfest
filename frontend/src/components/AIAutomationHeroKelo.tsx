// @ts-nocheck
"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export default function AIAutomationHeroKelo({ className }: { className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = 0.6;
    }
  }, []);

  return (
    <>
      <section className={"min-h-[110vh] flex flex-col bg-black relative w-full " + (className || "")}>
        {/* Video Background */}
        <video
          ref={videoRef}
          autoPlay
          muted
          loop
          playsInline
          className="absolute inset-0 w-full h-full object-cover z-0"
        >
          <source src="https://cdn.jiro.build/Kelo/Hero%201%20Video.mp4" type="video/mp4" />
        </video>

        {/* Lighter Overlay */}
        <div className="absolute inset-0 bg-black/20 z-[1]" />

        {/* Navigation Bar */}
        <motion.nav
          initial={{ y: -20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" as const }}
          className="absolute top-6 left-0 right-0 z-50 px-6"
        >
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center justify-between p-2 px-4 rounded-full bg-white/5 backdrop-blur-xl border border-white/10">
              <div className="flex items-center">
                <img
                  src="https://cdn.jiro.build/Kelo/Kelo%20White.svg"
                  alt="Kelo Logo"
                  className="h-[22px] w-auto"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="hidden md:flex items-center gap-5">
                {["Features", "Solutions", "Pricing", "About"].map((item: string) => (
                  <a
                    key={item}
                    href={"#" + item.toLowerCase()}
                    className="text-[13px] font-medium text-white/70 hover:text-white transition-colors relative group"
                  >
                    {item}
                    <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-white transition-all group-hover:w-full" />
                  </a>
                ))}
              </div>

              <div className="hidden md:flex items-center gap-2">
                <button className="text-[13px] font-medium text-white/70 hover:text-white transition-colors px-2 py-1.5">
                  Log in
                </button>
                <button className="rounded-full px-4 py-1.5 text-[13px] font-semibold bg-white text-black hover:bg-white/90 transition-all hover:scale-105 active:scale-95">
                  Get Started
                </button>
              </div>

              {/* Hamburger Button */}
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="md:hidden flex flex-col items-center justify-center w-8 h-8 gap-[5px]"
                aria-label="Toggle menu"
              >
                <span className={"block w-5 h-[2px] bg-white transition-all duration-300 " + (menuOpen ? "rotate-45 translate-y-[7px]" : "")} />
                <span className={"block w-5 h-[2px] bg-white transition-all duration-300 " + (menuOpen ? "opacity-0" : "")} />
                <span className={"block w-5 h-[2px] bg-white transition-all duration-300 " + (menuOpen ? "-rotate-45 -translate-y-[7px]" : "")} />
              </button>
            </div>

            {/* Mobile Menu */}
            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25, ease: "easeOut" as const }}
                  className="md:hidden mt-2 rounded-2xl bg-black/60 backdrop-blur-xl border border-white/10 p-4 flex flex-col gap-3"
                >
                  {["Features", "Solutions", "Pricing", "About"].map((item: string) => (
                    <a
                      key={item}
                      href={"#" + item.toLowerCase()}
                      onClick={() => setMenuOpen(false)}
                      className="text-[15px] font-medium text-white/70 hover:text-white transition-colors py-2 px-3 rounded-lg hover:bg-white/10"
                    >
                      {item}
                    </a>
                  ))}
                  <div className="border-t border-white/10 pt-3 mt-1 flex flex-col gap-2">
                    <button className="text-[15px] font-medium text-white/70 hover:text-white transition-colors py-2 px-3 rounded-lg hover:bg-white/10 text-left">
                      Log in
                    </button>
                    <button className="rounded-full px-5 py-2.5 text-[15px] font-semibold bg-white text-black hover:bg-white/90 transition-all">
                      Get Started
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.nav>

        <div className="relative flex-1 flex flex-col items-center justify-center text-center px-6 pt-[148px] pb-16 z-10">
          {/* Background Decorative Glow */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-white/5 rounded-full blur-[120px] pointer-events-none z-0" />

          {/* Content Wrapper */}
          <div className="flex flex-col items-center w-full relative z-10">

            {/* Eyebrow Badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: "easeOut" as const }}
              className="mb-6 px-4 py-1.5 rounded-full bg-white/5 backdrop-blur-md border border-white/10 flex items-center gap-2 group cursor-default"
            >
              <span className="flex h-2 w-2 rounded-full bg-white animate-pulse" />
              <span className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80 group-hover:text-white transition-colors">
                New: AI-Powered Sales Engine
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.1, ease: "easeOut" as const }}
              className="text-center font-semibold text-5xl md:text-6xl lg:text-[72px] leading-[1.05] tracking-[-0.03em] text-white max-w-4xl mt-0 mb-6"
            >
              Power Your Business with<br />
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-white via-white/80 to-white/60">
                AI Intelligence
              </span>
            </motion.h1>

            {/* Subheadline */}
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.2, ease: "easeOut" as const }}
              className="text-center text-base md:text-lg text-white/70 max-w-[520px] leading-relaxed mb-10"
            >
              Leverage advanced AI algorithms to optimize your operations, enhance decision-making, and drive sustainable growth for your enterprise.
            </motion.p>

            {/* CTA Button + Microcopy */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.3, ease: "easeOut" as const }}
              className="flex flex-col items-center gap-4"
            >
              <div className="relative group">
                <div className="absolute -inset-1 bg-white/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition duration-500" />
                <button className="relative rounded-full px-10 py-4 text-base font-semibold bg-white text-black hover:bg-white/90 transition-all shadow-2xl hover:scale-105 active:scale-95 overflow-hidden">
                  Get 14 Days Free Trial
                </button>
              </div>
              <div className="flex items-center gap-2 text-sm text-white/50">
                <svg className="w-4 h-4 text-white/40" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                No Credit Card Required
              </div>
            </motion.div>

          </div>

          {/* Scroll Indicator */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1, duration: 1 }}
            className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2"
          >
            <span className="text-[10px] uppercase tracking-[0.3em] text-white/30 font-semibold">Scroll</span>
            <div className="w-[1px] h-12 bg-gradient-to-b from-white/40 to-transparent" />
          </motion.div>
        </div>
      </section>
    </>
  );
}