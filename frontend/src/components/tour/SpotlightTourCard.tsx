// Kartu popover interaktif untuk panduan langkah demi langkah dengan navigasi Lanjut, Kembali, dan Lewati.
"use client";

import { useLayoutEffect, useState, type CSSProperties, type RefObject } from "react";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { computeCardLayout } from "./tour-layout";
import type { TourStep, TourTargetBox, ViewportSize } from "./types";

export function SpotlightTourCard({
  cardRef,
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
  cardRef: RefObject<HTMLElement | null>;
  step: TourStep;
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
  const [measuredHeight, setMeasuredHeight] = useState<number | undefined>(undefined);

  useLayoutEffect(() => {
    const node = cardRef.current;
    if (!node) return;
    const sync = () => {
      const nextHeight = Math.ceil(node.getBoundingClientRect().height);
      if (nextHeight > 0) setMeasuredHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(node);
    return () => observer.disconnect();
  }, [cardRef, step.id, viewport.width]);

  const layout = computeCardLayout(targetBox, viewport, step.placement, measuredHeight);
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const contentStyle = {
    "--tour-shift": `${direction > 0 ? 6 : -6}px`,
  } as CSSProperties;

  return (
    <section
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="spotlight-tour-title"
      aria-describedby="spotlight-tour-desc"
      tabIndex={-1}
      style={{
        top: `${layout.top}px`,
        left: `${layout.left}px`,
        width: `${layout.width}px`,
        transformOrigin: layout.transformOrigin,
      }}
      className="spotlight-tour-card max-h-[calc(100dvh-28px)] overflow-y-auto rounded-2xl border border-line bg-canvas p-4 text-ink shadow-[0_24px_56px_-12px_rgba(13,24,41,0.34)] outline-none sm:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary dark:bg-sky/15 dark:text-sky">
            <Compass className="size-3 shrink-0" aria-hidden="true" />
            <span>{step.badge}</span>
          </span>
          <span className="text-xs font-medium text-muted tabular-nums">
            {stepIndex + 1} / {totalSteps}
          </span>
        </div>

        <button
          type="button"
          onClick={onSkip}
          aria-label="Tutup panduan"
          title="Tutup panduan"
          className="spotlight-tour-btn spotlight-tour-btn--ghost grid size-8 place-items-center rounded-full text-muted"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {totalSteps > 1 ? (
        <div className="mt-3 flex gap-1.5" role="group" aria-label="Kemajuan langkah panduan">
          {Array.from({ length: totalSteps }).map((_, idx) => {
            const active = idx === stepIndex;
            const completed = idx < stepIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onGoTo(idx)}
                aria-label={`Langkah ${idx + 1} dari ${totalSteps}`}
                aria-current={active ? "step" : undefined}
                className="flex-1 cursor-pointer py-1 outline-none"
              >
                <span
                  className={cn(
                    "block h-1 w-full rounded-full transition-colors duration-200",
                    active ? "bg-primary dark:bg-sky" : completed ? "bg-sky" : "bg-line",
                  )}
                />
              </button>
            );
          })}
        </div>
      ) : null}

      <div
        key={step.id}
        data-instant={instant ? "true" : "false"}
        style={contentStyle}
        className="spotlight-tour-content mt-3 space-y-2"
      >
        <h2
          id="spotlight-tour-title"
          className="font-display text-[17px] font-semibold leading-snug tracking-[-0.02em] text-ink"
        >
          {step.title}
        </h2>
        <p id="spotlight-tour-desc" className="text-[13px] leading-relaxed text-muted">
          {step.description}
        </p>
        <p className="rounded-xl border border-line bg-canvas-soft px-3 py-2 text-[12px] leading-relaxed text-ink">
          <span className="font-semibold text-primary dark:text-sky">Tip: </span>
          {step.tip}
        </p>
      </div>

      <footer className="mt-4 flex items-center justify-between gap-2 pt-1">
        {!isLast ? (
          <button
            type="button"
            onClick={onSkip}
            className="spotlight-tour-btn spotlight-tour-btn--ghost min-h-[38px] rounded-xl px-2.5 text-[13px] font-medium text-muted"
          >
            Lewati
          </button>
        ) : (
          <span className="text-xs font-medium text-muted">Panduan selesai</span>
        )}

        <div className="flex items-center gap-2">
          {!isFirst ? (
            <button
              type="button"
              onClick={onPrev}
              className="spotlight-tour-btn spotlight-tour-btn--secondary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-line bg-canvas px-3 text-[13px] font-medium text-ink"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Kembali</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onNext}
            className="spotlight-tour-btn spotlight-tour-btn--primary inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-primary px-4 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.28)]"
          >
            <span>{isFirst && totalSteps > 1 ? "Mulai panduan" : isLast ? "Selesai" : "Lanjut"}</span>
            {isLast ? (
              <Check className="size-3.5" aria-hidden="true" />
            ) : (
              <ArrowRight className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </footer>
    </section>
  );
}
