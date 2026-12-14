/** Pemuat dinamis tanpa SSR untuk kanvas 3D bersama di halaman landing. */
"use client";

import dynamic from "next/dynamic";
import type { RefObject } from "react";

const SharedSceneCanvas = dynamic(() => import("./SharedSceneCanvas"), {
  ssr: false,
});

export function SharedSceneCanvasLazy({
  eventSource,
}: {
  eventSource: RefObject<HTMLElement | null>;
}) {
  return <SharedSceneCanvas eventSource={eventSource} />;
}
