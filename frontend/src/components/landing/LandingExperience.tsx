"use client";

import { useState } from "react";
import { useTheme } from "@/components/theme-provider";
import { VirtyPageWidget } from "@/components/virty/VirtyPageWidget";
import CloudTeleportSection from "./CloudTeleportSection";
import FaqSection from "./FaqSection";
import FeaturesSection from "./FeaturesSection";
import Hero from "./Hero";
import MascotSection from "./MascotSection";
import "./landing.css";

export function LandingExperience() {
  const { resolvedTheme, setTheme } = useTheme();
  const [entered, setEntered] = useState(false);
  const mode = resolvedTheme === "dark" ? "dark" : "light";
  const dark = mode === "dark";

  return (
    <main className={entered ? undefined : "h-[100svh] min-h-[320px] overflow-clip"}>
      <Hero onEnter={() => setEntered(true)} mode={mode} onToggleMode={() => setTheme(dark ? "light" : "dark")} />
      <div inert={!entered} aria-hidden={!entered}>
        <MascotSection dark={dark} />
        <FeaturesSection dark={dark} />
        <div className={`landing-atmosphere ${dark ? "landing-atmosphere--dark" : ""}`}>
          <FaqSection dark={dark} />
          <CloudTeleportSection dark={dark} />
        </div>
      </div>
      <VirtyPageWidget view="home" />
    </main>
  );
}
