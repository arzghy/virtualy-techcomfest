/** Kanvas WebGL tunggal penuh-layar untuk seluruh scene 3D dalam halaman melalui drei View.Port. */
"use client";

import { Suspense, useEffect, useState, type RefObject } from "react";
import { View } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useWebGLSupport } from "./utils/webgl";

function FrameClearBeforeViews() {
  useFrame((state) => {
    state.gl.setScissorTest(false);
    state.gl.clear();
  }, -1);

  return null;
}

function ScrollViewportSync() {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    let rafId = 0;

    const scheduleInvalidate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        invalidate();
      });
    };

    window.addEventListener("scroll", scheduleInvalidate, { passive: true });
    window.addEventListener("resize", scheduleInvalidate, { passive: true });
    window.addEventListener("virtualy-3d-invalidate", scheduleInvalidate);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleInvalidate);
      window.removeEventListener("resize", scheduleInvalidate);
      window.removeEventListener("virtualy-3d-invalidate", scheduleInvalidate);
    };
  }, [invalidate]);

  return null;
}

export default function SharedSceneCanvas({
  eventSource,
}: {
  eventSource: RefObject<HTMLElement | null>;
}) {
  const webglSupported = useWebGLSupport();
  const [sourceReady, setSourceReady] = useState(false);

  useEffect(() => {
    if (eventSource.current) {
      setSourceReady(true);
    }
  }, [eventSource]);

  if (!webglSupported || !sourceReady) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[25]"
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 1.5]}
        frameloop="demand"
        eventSource={eventSource as RefObject<HTMLElement>}
        eventPrefix="client"
        gl={{
          alpha: true,
          antialias: true,
          powerPreference: "high-performance",
        }}
      >
        <Suspense fallback={null}>
          <FrameClearBeforeViews />
          <ScrollViewportSync />
          <View.Port />
        </Suspense>
      </Canvas>
    </div>
  );
}
