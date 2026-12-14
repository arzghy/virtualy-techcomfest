// Virty interaktif dengan pelacakan spring kursor, bayangan pijak, dan animasi 3 pose lembut.
"use client";

import { motion, useMotionValue, useSpring } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import "./virty-greeting.css";

export type VirtyPose = "smile" | "excited" | "laugh";

interface VirtyGreetingProps {
  compact?: boolean;
  className?: string;
  forcedPose?: VirtyPose | null;
  onGreet?: () => void;
  onProximityChange?: (near: boolean) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function VirtyGreeting({
  compact = false,
  className = "",
  forcedPose = null,
  onGreet,
  onProximityChange,
}: VirtyGreetingProps) {
  const [near, setNear] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [burstActive, setBurstActive] = useState(false);
  const reducedMotion = useReducedMotion();

  const buttonRef = useRef<HTMLButtonElement>(null);
  const nearRef = useRef(false);
  const burstTimerRef = useRef<number | null>(null);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawRot = useMotionValue(0);

  const springConfig = { stiffness: 150, damping: 16, mass: 0.7 };
  const springX = useSpring(rawX, springConfig);
  const springY = useSpring(rawY, springConfig);
  const springRot = useSpring(rawRot, springConfig);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button || reducedMotion || !window.matchMedia("(pointer: fine)").matches) {
      rawX.set(0);
      rawY.set(0);
      rawRot.set(0);
      return;
    }

    const radius = compact ? 140 : 230;
    let rect = button.getBoundingClientRect();
    let rafId = 0;

    const refreshRect = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (buttonRef.current) rect = buttonRef.current.getBoundingClientRect();
      });
    };

    const setInactive = () => {
      if (nearRef.current) {
        nearRef.current = false;
        setNear(false);
        onProximityChange?.(false);
      }
      rawX.set(0);
      rawY.set(0);
      rawRot.set(0);
    };

    const handlePointerMove = (event: PointerEvent) => {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = event.clientX - cx;
      const dy = event.clientY - cy;
      const distance = Math.hypot(dx, dy);

      if (distance <= radius) {
        if (!nearRef.current) {
          nearRef.current = true;
          setNear(true);
          onProximityChange?.(true);
        }
        const falloff = 1 - distance / radius;
        const maxShift = compact ? 4 : 9;
        rawX.set(clamp((dx / radius) * maxShift * (0.65 + falloff), -maxShift, maxShift));
        rawY.set(clamp((dy / radius) * (maxShift * 0.55), -5, 5));
        rawRot.set(clamp((dx / radius) * 4.5, -4.5, 4.5));
      } else {
        setInactive();
      }
    };

    window.addEventListener("resize", refreshRect, { passive: true });
    window.addEventListener("scroll", refreshRect, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("pointerleave", setInactive);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", refreshRect);
      window.removeEventListener("scroll", refreshRect);
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerleave", setInactive);
    };
  }, [compact, reducedMotion, rawX, rawY, rawRot, onProximityChange]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const handleClick = () => {
    onGreet?.();
    setBurstActive(true);
    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
    }
    burstTimerRef.current = window.setTimeout(() => {
      setBurstActive(false);
      burstTimerRef.current = null;
    }, 2400);
  };

  const active = near || hovered || burstActive;

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="Sapa Virty"
      aria-pressed={burstActive}
      className={`virty-greeting ${compact ? "virty-greeting--compact" : ""} ${className}`}
      onClick={handleClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span aria-hidden="true" data-active={active ? "true" : "false"} className="virty-shadow" />
      <motion.span
        aria-hidden="true"
        className="virty-motion-wrap"
        style={reducedMotion ? undefined : { x: springX, y: springY, rotate: springRot }}
      >
        <span
          data-active={active ? "true" : "false"}
          data-pose={active ? undefined : forcedPose ?? undefined}
          className="virty-greeting__art"
        />
      </motion.span>
    </button>
  );
}

export { VirtyIntroduction } from "./VirtyIntroduction";
