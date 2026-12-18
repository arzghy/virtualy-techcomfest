// Hook umum pengelola tur panduan spotlight, pelacakan target, scroll otomatis, dan event replay.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { measureTourTargetBox, resolveTourSelector } from "./tour-layout";
import type { TourStep, TourTargetBox, ViewportSize } from "./types";

const TOUR_START_EVENT = "virtualy:start-tour";
const TOUR_CONTROL_EVENT = "virtualy:control-tour";
const VIRTY_PANEL_TOUR_KEY = "virtualy:tour:virty-panel:v1";
const PANEL_TOUR_KEYS = new Set([
  VIRTY_PANEL_TOUR_KEY,
  "virtualy:tour:store-designer:v1",
  "virtualy:tour:product-studio:v1",
  "virtualy:tour:create-store:v1",
  "virtualy:tour:cashier:v1",
]);

export type SpotlightTourOperation = "start" | "stop" | "next" | "prev";
export type SpotlightTourTarget = "page" | "virty";

export function triggerSpotlightTour(storageKey: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_START_EVENT, { detail: { key: storageKey } }));
}

export function controlSpotlightTour(
  operation: SpotlightTourOperation,
  target: SpotlightTourTarget = "page",
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(TOUR_CONTROL_EVENT, { detail: { operation, target } }));
}

export function useSpotlightTour({
  storageKey,
  steps,
  autoStart = true,
  autoStartDelayMs = 650,
  blocked = false,
  activeAllowed = true,
  onStepEnter,
  syncDeps = [],
}: {
  storageKey: string;
  steps: TourStep[];
  autoStart?: boolean;
  autoStartDelayMs?: number;
  blocked?: boolean;
  activeAllowed?: boolean;
  onStepEnter?: (step: TourStep) => void;
  syncDeps?: unknown[];
}) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [instant, setInstant] = useState(false);
  const [targetBox, setTargetBox] = useState<TourTargetBox | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 1280, height: 800 });

  const autoStartedRef = useRef(false);
  const onStepEnterRef = useRef(onStepEnter);
  onStepEnterRef.current = onStepEnter;
  const currentStep = steps[stepIndex];

  const markFinished = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, "done");
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi mode privat peramban.
    }
  }, [storageKey]);

  const measureTarget = useCallback(() => {
    const size = { width: window.innerWidth, height: window.innerHeight };
    setViewport((prev) => (prev.width === size.width && prev.height === size.height ? prev : size));
    setTargetBox(open && currentStep ? measureTourTargetBox(currentStep, size) : null);
  }, [open, currentStep]);

  useEffect(() => {
    if (!activeAllowed && open) setOpen(false);
  }, [activeAllowed, open]);

  useEffect(() => {
    if (!autoStart || !activeAllowed || autoStartedRef.current || blocked || steps.length === 0) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(storageKey) === "done";
    } catch {
      seen = false;
    }
    if (seen) {
      autoStartedRef.current = true;
      return;
    }

    const timer = window.setTimeout(() => {
      autoStartedRef.current = true;
      setStepIndex(0);
      setDirection(1);
      setInstant(false);
      setOpen(true);
    }, autoStartDelayMs);

    return () => window.clearTimeout(timer);
  }, [autoStart, autoStartDelayMs, activeAllowed, blocked, steps.length, storageKey]);

  useEffect(() => {
    if (!open || !currentStep) return;
    onStepEnterRef.current?.(currentStep);
    if (currentStep.scrollIntoView) {
      const selector = resolveTourSelector(currentStep, window.innerWidth);
      const el = selector ? document.querySelector<HTMLElement>(selector) : null;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top < 72 || rect.bottom > window.innerHeight - 24) {
          const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
        }
      }
    }
  }, [open, currentStep]);

  useEffect(() => {
    if (!open) {
      setTargetBox(null);
      return;
    }

    let raf = window.requestAnimationFrame(measureTarget);
    const t1 = window.setTimeout(measureTarget, 240);
    const t2 = window.setTimeout(measureTarget, 420);

    const onViewportChange = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(measureTarget);
    };

    const selector = resolveTourSelector(currentStep, window.innerWidth);
    const targetEl = selector ? document.querySelector<HTMLElement>(selector) : null;
    const observer = typeof ResizeObserver !== "undefined" && targetEl ? new ResizeObserver(onViewportChange) : null;
    if (targetEl && observer) observer.observe(targetEl);

    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, { capture: true, passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      observer?.disconnect();
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentStep, measureTarget, ...syncDeps]);

  const restart = useCallback(() => {
    if (steps.length === 0) return;
    autoStartedRef.current = true;
    setStepIndex(0);
    setDirection(1);
    setInstant(false);
    setOpen(true);
  }, [steps.length]);

  useEffect(() => {
    const onStartEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === storageKey) restart();
    };
    window.addEventListener(TOUR_START_EVENT, onStartEvent);
    return () => window.removeEventListener(TOUR_START_EVENT, onStartEvent);
  }, [storageKey, restart]);

  const skip = useCallback(() => {
    markFinished();
    setOpen(false);
  }, [markFinished]);

  const next = useCallback(
    (fromKeyboard = false) => {
      if (stepIndex >= steps.length - 1) {
        markFinished();
        setOpen(false);
        return;
      }
      setDirection(1);
      setInstant(fromKeyboard);
      setStepIndex((index) => Math.min(steps.length - 1, index + 1));
    },
    [stepIndex, steps.length, markFinished],
  );

  const prev = useCallback((fromKeyboard = false) => {
    setStepIndex((index) => {
      if (index <= 0) return 0;
      setDirection(-1);
      setInstant(fromKeyboard);
      return index - 1;
    });
  }, []);

  const goTo = useCallback(
    (targetIndex: number) => {
      if (targetIndex < 0 || targetIndex >= steps.length || targetIndex === stepIndex) return;
      setDirection(targetIndex > stepIndex ? 1 : -1);
      setInstant(false);
      setStepIndex(targetIndex);
    },
    [stepIndex, steps.length],
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        skip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        event.stopPropagation();
        next(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        event.stopPropagation();
        prev(true);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, skip, next, prev]);

  useEffect(() => {
    const onControlEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ operation?: SpotlightTourOperation; target?: SpotlightTourTarget }>).detail;
      const op = detail?.operation;
      if (!op) return;
      const target = detail?.target ?? "page";
      const isVirtyTour = storageKey === VIRTY_PANEL_TOUR_KEY;
      const isPageTour = !PANEL_TOUR_KEYS.has(storageKey);
      if (op === "start") {
        const matchesTarget = target === "virty" ? isVirtyTour : isPageTour;
        if (matchesTarget && activeAllowed && steps.length > 0) restart();
        return;
      }
      if (!open) return;
      if (op === "stop") skip();
      else if (op === "next") next(false);
      else if (op === "prev") prev(false);
    };
    window.addEventListener(TOUR_CONTROL_EVENT, onControlEvent);
    return () => window.removeEventListener(TOUR_CONTROL_EVENT, onControlEvent);
  }, [storageKey, activeAllowed, steps.length, open, restart, skip, next, prev]);

  return { open, stepIndex, currentStep, direction, instant, targetBox, viewport, restart, next, prev, goTo, skip };
}
