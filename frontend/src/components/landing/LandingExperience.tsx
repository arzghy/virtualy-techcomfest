/** Pengatur utama halaman depan Virtualy: Hero 3D, narasi editorial hangat, dan alur warna mulus. */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SharedSceneCanvasLazy } from "@/components/3d/SharedSceneCanvasLazy";
import { useTheme } from "@/components/theme-provider";
import { checkUserHasStore } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { extractAuthNavUser, type AuthNavUser } from "@/lib/user-display";
import {
  AtelierAwningDivider,
  AtelierCloudHorizonDivider,
  AtelierFaqCanopyDivider,
  AtelierSkylineDivider,
  AtelierStitchDivider,
} from "./AtelierDividers";
import AudienceSection from "./AudienceSection";
import CloudTeleportSection from "./CloudTeleportSection";
import FaqSection from "./FaqSection";
import FittingSection from "./FittingSection";
import type { LandingNavId } from "./Hero";
import JourneySection from "./JourneySection";
import LandingFooter from "./LandingFooter";
import PickupSection from "./PickupSection";
import { useBoutiqueAudio } from "./useBoutiqueAudio";
import VirtualyHeroGlassNav from "./VirtualyHeroGlassNav";
import VirtualyKeloHero from "./VirtualyKeloHero";
import { VirtyIntroBackdrop } from "./VirtyIntroBackdrop";
import { VirtyIntroduction } from "./VirtyGreeting";
import VirtySection from "./VirtySection";
import WayfindingHud from "./WayfindingHud";
import "./landing-atelier.css";
import "./landing.css";

type ActiveChapterId = LandingNavId | "pickup";

const SECTION_IDS: ActiveChapterId[] = [
  "toko",
  "journey",
  "for-shops",
  "fitting",
  "pickup",
  "virty",
  "faq",
  "teleport-toko",
];

const DEV_BREAK_FIXTURES: Record<"demo" | "worst", AuthNavUser> = {
  demo: {
    id: "demo-user",
    name: "Nadya Pratama",
    email: "nadya.pratama@example.com",
    avatarUrl: null,
    hasStore: false,
  },
  worst: {
    id: "worst-user",
    name: "Aleksandra Wiśniewska-Kowalczyk · Đặng Thị Ngọc Hân III",
    email: "bartholomew.fitzgerald@northwind-industries-holdings.example.com",
    avatarUrl: "https://example.invalid/avatar-404.png",
    hasStore: true,
  },
};

export function LandingExperience({
  initialUser = null,
  skipSplashInitial = false,
  devBreakUi = false,
}: {
  initialUser?: AuthNavUser | null;
  skipSplashInitial?: boolean;
  devBreakUi?: boolean;
}) {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [authUser, setAuthUser] = useState<AuthNavUser | null>(initialUser);
  const [signingOut, setSigningOut] = useState(false);
  const [breakMode, setBreakMode] = useState<"live" | "demo" | "worst">(
    devBreakUi ? "demo" : "live",
  );
  const [motionReduced, setMotionReduced] = useState(false);
  const [activeSection, setActiveSection] = useState<ActiveChapterId>("toko");
  const [pastHero, setPastHero] = useState(false);
  const [simActive, setSimActive] = useState(false);
  const [inlineSimOpen, setInlineSimOpen] = useState(false);
  const [atFooter, setAtFooter] = useState(false);
  const mainRef = useRef<HTMLElement>(null);
  const heroWrapRef = useRef<HTMLDivElement>(null);

  const mode = resolvedTheme === "dark" ? "dark" : "light";
  const dark = mode === "dark";
  const audio = useBoutiqueAudio();

  useEffect(() => {
    if (!skipSplashInitial) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("entered")) {
      url.searchParams.delete("entered");
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [skipSplashInitial]);

  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    const supabase = createClient();
    let cancelled = false;

    const syncUser = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (cancelled) return;
        if (!user) {
          setAuthUser(null);
          return;
        }
        const hasStore = await checkUserHasStore(supabase, user.id);
        if (!cancelled) setAuthUser(extractAuthNavUser(user, hasStore));
      } catch {
        // Biarkan state server tetap tampil bila pengecekan klien gagal sementara.
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setAuthUser(null);
        return;
      }
      void syncUser();
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (hasSupabaseConfig()) {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      setAuthUser(null);
      if (devBreakUi) setBreakMode("live");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }, [signingOut, devBreakUi, router]);

  const displayedUser =
    devBreakUi && breakMode !== "live" ? DEV_BREAK_FIXTURES[breakMode] : authUser;

  useEffect(() => {
    const osReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (osReduced) setMotionReduced(true);
  }, []);

  useEffect(() => {
    if (motionReduced) document.documentElement.dataset.motion = "reduced";
    else delete document.documentElement.dataset.motion;
    return () => {
      delete document.documentElement.dataset.motion;
    };
  }, [motionReduced]);

  useEffect(() => {
    const heroEl = heroWrapRef.current;
    if (!heroEl) return;
    const heroObserver = new IntersectionObserver(
      ([entry]) => setPastHero(!entry.isIntersecting),
      { threshold: 0.14 },
    );
    heroObserver.observe(heroEl);

    const ratios = new Map<ActiveChapterId, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const id = entry.target.id as ActiveChapterId;
          if (!SECTION_IDS.includes(id)) return;
          if (entry.isIntersecting) ratios.set(id, entry.intersectionRatio);
          else ratios.delete(id);
        });
        const best = [...ratios.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
        if (best) setActiveSection(best);
      },
      { rootMargin: "-20% 0px -45% 0px", threshold: [0.05, 0.25, 0.5, 0.75] },
    );

    SECTION_IDS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    const footerEl = document.getElementById("landing-footer");
    let footerObserver: IntersectionObserver | undefined;
    if (footerEl) {
      footerObserver = new IntersectionObserver(
        ([entry]) => setAtFooter(entry.isIntersecting),
        { threshold: 0.15 },
      );
      footerObserver.observe(footerEl);
    }

    return () => {
      heroObserver.disconnect();
      observer.disconnect();
      footerObserver?.disconnect();
    };
  }, []);

  const navHighlight: LandingNavId =
    activeSection === "pickup" ? "journey" : activeSection;

  return (
    <main ref={mainRef} className="virtualy-landing">
      <SharedSceneCanvasLazy eventSource={mainRef} />
      <VirtualyHeroGlassNav
        visible={!simActive && !inlineSimOpen}
        pastHero={pastHero}
        overDarkSurface={dark}
        mode={mode}
        activeSection={navHighlight}
        motionReduced={motionReduced}
        audioPlaying={audio.playing}
        user={displayedUser}
        signingOut={signingOut}
        onSignOut={handleSignOut}
        onToggleAudio={audio.toggle}
        onToggleMode={() => setTheme(dark ? "light" : "dark")}
      />

      <div id="toko" ref={heroWrapRef}>
        <VirtualyKeloHero
          mode={mode}
          motionReduced={motionReduced}
          skipSplash={skipSplashInitial || devBreakUi}
          isLoggedIn={Boolean(displayedUser)}
        />
      </div>

      <div className={`relative overflow-hidden ${dark ? "atelier-paper--dark" : "atelier-paper"}`}>
        <VirtyIntroBackdrop dark={dark} />
        <VirtyIntroduction dark={dark} />
      </div>

      {/* Ritme Atelier Storybook: Paviliun Royal Blue bergantian dengan kanvas terang & pembatas ilustratif. */}
      <JourneySection dark={dark} motionReduced={motionReduced} />

      <AtelierAwningDivider dark={dark} />

      <AudienceSection dark={dark} isLoggedIn={Boolean(displayedUser)} />

      <AtelierStitchDivider dark={dark} />

      <FittingSection dark={dark} motionReduced={motionReduced} />

      <AtelierSkylineDivider dark={dark} />

      <PickupSection dark={dark} />

      <AtelierCloudHorizonDivider dark={dark} />

      <VirtySection dark={dark} />

      <AtelierFaqCanopyDivider dark={dark} />

      <div className={`landing-atmosphere ${dark ? "landing-atmosphere--dark" : ""}`}>
        <FaqSection dark={dark} />
        <CloudTeleportSection
          dark={dark}
          onSimulationActiveChange={setSimActive}
          onInlineStageChange={setInlineSimOpen}
        />
      </div>

      <LandingFooter dark={dark} isLoggedIn={Boolean(displayedUser)} />

      {devBreakUi ? (
        <div
          role="group"
          aria-label="Break UI data toggle"
          className="fixed bottom-3 left-3 z-[90] flex items-center gap-1 whitespace-nowrap rounded-full bg-neutral-900/90 p-1 font-sans text-[11px] text-neutral-300 shadow-lg ring-1 ring-white/15 sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 sm:text-xs"
        >
          {(["live", "demo", "worst"] as const).map((state) => (
            <button
              key={state}
              type="button"
              onClick={() => setBreakMode(state)}
              className={`rounded-full px-3 py-1 font-medium ${
                breakMode === state ? "bg-white text-neutral-900" : "hover:text-white"
              }`}
            >
              {state === "live" ? "Guest / Live" : state === "demo" ? "Demo data" : "Worst case"}
            </button>
          ))}
        </div>
      ) : null}

      <WayfindingHud
        visible={pastHero && activeSection !== "toko" && !simActive && !inlineSimOpen && !atFooter}
        activeSection={activeSection}
        dark={dark}
      />
    </main>
  );
}
