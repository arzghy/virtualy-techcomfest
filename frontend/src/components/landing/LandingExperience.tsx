"use client";

import { useTheme } from "@/components/theme-provider";
import Hero from "./Hero";
import MascotSection from "./MascotSection";
import "./landing.css";

export function LandingExperience() {
  const { resolvedTheme, setTheme } = useTheme();
  const mode = resolvedTheme === "dark" ? "dark" : "light";

  return (
    <main>
      <Hero mode={mode} onToggleMode={() => setTheme(mode === "dark" ? "light" : "dark")} />
      <MascotSection dark={mode === "dark"} />
    </main>
  );
}
