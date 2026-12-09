"use client";

import { useTheme } from "@/components/theme-provider";
import CloudTeleportSection from "./CloudTeleportSection";
import FaqSection from "./FaqSection";
import FeaturesSection from "./FeaturesSection";
import Hero from "./Hero";
import MascotSection from "./MascotSection";
import "./landing.css";

export function LandingExperience() {
  const { resolvedTheme, setTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : "light";
  const dark = mode === "dark";

  return (
    <main>
      <Hero mode={mode} onToggleMode={() => setTheme(dark ? "light" : "dark")} />
      <MascotSection dark={dark} />
      <FeaturesSection dark={dark} />
      <div className={`landing-atmosphere ${dark ? "landing-atmosphere--dark" : ""}`}>
        <FaqSection dark={dark} />
        <CloudTeleportSection dark={dark} />
      </div>
    </main>
  );
}
