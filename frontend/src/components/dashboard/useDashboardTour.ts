// Hook pengelola status, posisi sorotan, sinkronisasi sidebar, dan navigasi keyboard panduan dashboard.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TOUR_STORAGE_KEY, type DashboardTourStep } from "./tour-steps";

export interface ViewportSize {
  width: number;
  height: number;
}

export interface TourTargetBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

function resolveTargetSelector(step: DashboardTourStep | undefined, viewportWidth: number): string | null {
  if (!step) return null;
  if (viewportWidth < 1024 && step.mobileSelector) return step.mobileSelector;
  return step.selector;
}

export function useDashboardTour({
  steps,
  sidebarOpen,
  setSidebarOpen,
  blocked,
}: {
  steps: DashboardTourStep[];
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  blocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [instant, setInstant] = useState(false);
  const [targetBox, setTargetBox] = useState<TourTargetBox | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 1280, height: 800 });

  const autoStartedRef = useRef(false);
  const currentStep = steps[stepIndex];

  const markFinished = useCallback(() => {
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, "done");
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi mode privat peramban.
    }
  }, []);

  const measureTarget = useCallback(() => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    setViewport((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));

    if (!open || !currentStep) {
      setTargetBox(null);
      return;
    }

    const selector = resolveTargetSelector(currentStep, width);
    if (!selector) {
      setTargetBox(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(selector);
    if (!el) {
      setTargetBox(null);
      return;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      setTargetBox(null);
      return;
    }

    const pad = currentStep.padding ?? 6;
    const clampedTop = Math.max(4, rect.top - pad);
    const clampedLeft = Math.max(4, rect.left - pad);
    const maxW = Math.max(0, width - clampedLeft - 4);
    const maxH = Math.max(0, height - clampedTop - 4);

    setTargetBox({
      top: clampedTop,
      left: clampedLeft,
      width: Math.min(rect.width + pad * 2, maxW),
      height: Math.min(rect.height + pad * 2, maxH),
    });
  }, [open, currentStep]);

  useEffect(() => {
    if (autoStartedRef.current || blocked) return;
    let seen = false;
    try {
      seen = window.localStorage.getItem(TOUR_STORAGE_KEY) === "done";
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
    }, 650);

    return () => window.clearTimeout(timer);
  }, [blocked]);

  useEffect(() => {
    if (!open) return;
    if (currentStep?.requiresSidebar && !sidebarOpen) {
      setSidebarOpen(true);
    }
  }, [open, currentStep, sidebarOpen, setSidebarOpen]);

  useEffect(() => {
    if (!open) {
      setTargetBox(null);
      return;
    }

    let raf = window.requestAnimationFrame(measureTarget);
    const remeasureDelayed = window.setTimeout(measureTarget, 240);

    const onViewportChange = () => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(measureTarget);
    };

    const selector = resolveTargetSelector(currentStep, window.innerWidth);
    const targetEl = selector ? document.querySelector<HTMLElement>(selector) : null;
    const resizeObserver =
      typeof ResizeObserver !== "undefined" && targetEl
        ? new ResizeObserver(onViewportChange)
        : null;
    if (targetEl && resizeObserver) resizeObserver.observe(targetEl);

    window.addEventListener("resize", onViewportChange, { passive: true });
    window.addEventListener("scroll", onViewportChange, { capture: true, passive: true });

    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(remeasureDelayed);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, currentStep, sidebarOpen, measureTarget]);

  const restart = useCallback(() => {
    autoStartedRef.current = true;
    setStepIndex(0);
    setDirection(1);
    setInstant(false);
    setOpen(true);
  }, []);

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

  const prev = useCallback(
    (fromKeyboard = false) => {
      if (stepIndex <= 0) return;
      setDirection(-1);
      setInstant(fromKeyboard);
      setStepIndex((index) => Math.max(0, index - 1));
    },
    [stepIndex],
  );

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
        skip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        next(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        prev(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, skip, next, prev]);

  return {
    open,
    stepIndex,
    currentStep,
    direction,
    instant,
    targetBox,
    viewport,
    restart,
    next,
    prev,
    goTo,
    skip,
  };
}
