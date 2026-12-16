// Lapisan overlay tur interaktif dashboard: membuat lubang spotlight tajam dan merender kartu panduan.
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DashboardTourCard } from "./DashboardTourCard";
import type { DashboardTourStep } from "./tour-steps";
import type { TourTargetBox, ViewportSize } from "./useDashboardTour";
import "./dashboard-tour.css";

export function DashboardTour({
  open,
  step,
  stepIndex,
  totalSteps,
  direction,
  instant,
  targetBox,
  viewport,
  onNext,
  onPrev,
  onGoTo,
  onSkip,
}: {
  open: boolean;
  step: DashboardTourStep | undefined;
  stepIndex: number;
  totalSteps: number;
  direction: 1 | -1;
  instant: boolean;
  targetBox: TourTargetBox | null;
  viewport: ViewportSize;
  onNext: () => void;
  onPrev: () => void;
  onGoTo: (index: number) => void;
  onSkip: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [entered, setEntered] = useState(false);
  const maskId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setEntered(false);
      if (previousFocusRef.current) {
        previousFocusRef.current.focus({ preventScroll: true });
        previousFocusRef.current = null;
      }
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const raf = window.requestAnimationFrame(() => {
      setEntered(true);
      cardRef.current?.focus({ preventScroll: true });
    });

    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  if (!mounted || !open || !step) return null;

  const radius = Math.min(
    step.radius ?? 14,
    targetBox ? Math.round(Math.min(targetBox.width, targetBox.height) / 2) : 14,
  );

  return createPortal(
    <div className="dashboard-tour-root" data-entered={entered ? "true" : "false"}>
      <svg className="dashboard-tour-scrim" aria-hidden="true">
        <defs>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill="white" />
            {targetBox ? (
              <rect
                className="dashboard-tour-scrim__hole"
                x={targetBox.left}
                y={targetBox.top}
                width={targetBox.width}
                height={targetBox.height}
                rx={radius}
                ry={radius}
                fill="black"
              />
            ) : null}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          className="dashboard-tour-scrim__fill"
          mask={`url(#${maskId})`}
        />
      </svg>

      {targetBox ? (
        <div
          aria-hidden="true"
          className="dashboard-tour-ring"
          style={{
            width: `${targetBox.width}px`,
            height: `${targetBox.height}px`,
            borderRadius: `${radius}px`,
            transform: `translate3d(${targetBox.left}px, ${targetBox.top}px, 0)`,
          }}
        />
      ) : null}

      <DashboardTourCard
        cardRef={cardRef}
        step={step}
        stepIndex={stepIndex}
        totalSteps={totalSteps}
        direction={direction}
        instant={instant}
        targetBox={targetBox}
        viewport={viewport}
        onNext={onNext}
        onPrev={onPrev}
        onGoTo={onGoTo}
        onSkip={onSkip}
      />
    </div>,
    document.body,
  );
}
