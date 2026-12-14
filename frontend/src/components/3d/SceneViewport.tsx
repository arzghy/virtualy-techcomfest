/** Wadah viewport 3D berukuran tetap dengan IntersectionObserver, animasi masuk halus, dan fallback 2D. */
"use client";

import type { ReactNode } from "react";
import { View } from "@react-three/drei";
import { useWebGLSupport } from "./utils/webgl";
import { useInViewVisibility } from "@/hooks/useInViewVisibility";
import { useIsMobileViewport } from "@/hooks/useIsMobileViewport";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export interface SceneRenderState {
  isVisible: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
}

interface SceneViewportProps {
  className?: string;
  ariaLabel?: string;
  fallback: ReactNode;
  overlay?: ReactNode;
  rootMargin?: string;
  children: (state: SceneRenderState) => ReactNode;
}

export function SceneViewport({
  className = "",
  ariaLabel,
  fallback,
  overlay,
  rootMargin = "140px 0px",
  children,
}: SceneViewportProps) {
  const { ref, isVisible, hasEntered } = useInViewVisibility({ rootMargin });
  const webglSupported = useWebGLSupport();
  const isMobile = useIsMobileViewport();
  const reducedMotion = useReducedMotion();

  return (
    <div
      ref={ref}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      className={`relative overflow-hidden ${className}`}
    >
      {!webglSupported ? (
        fallback
      ) : (
        <>
          {!hasEntered && (
            <div className="pointer-events-none absolute inset-0 opacity-75">
              {fallback}
            </div>
          )}

          {hasEntered && (
            <View
              visible={isVisible}
              frames={isVisible ? Infinity : 1}
              className={`absolute inset-0 transition-opacity duration-500 ${
                isVisible ? "opacity-100" : "opacity-0"
              }`}
            >
              {isVisible ? children({ isVisible, isMobile, reducedMotion }) : null}
            </View>
          )}

          {overlay}
        </>
      )}
    </div>
  );
}
