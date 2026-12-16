// Mata Virty melacak kursor saat berada di dekat peluncur dengan cache posisi agar ringan.
import { useEffect, useRef } from "react";

interface VirtyGazeProps {
  reduced: boolean;
  className?: string;
  proximity?: number;
}

export function VirtyGaze({ reduced, className = "virty-launcher-face", proximity = 360 }: VirtyGazeProps) {
  const eyes = useRef<SVGGElement>(null);

  useEffect(() => {
    const node = eyes.current;
    const svg = node?.ownerSVGElement;
    if (!node || !svg || reduced || !window.matchMedia("(pointer: fine)").matches) return;

    let rect = svg.getBoundingClientRect();
    const updateRect = () => {
      rect = svg.getBoundingClientRect();
    };
    const reset = () => {
      node.style.transform = "";
    };

    const follow = (event: PointerEvent) => {
      if (rect.width === 0 || rect.height === 0) updateRect();
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height * 0.58;
      const distance = Math.hypot(x, y);
      if (distance > proximity) {
        reset();
        return;
      }
      const strength = ((1 - distance / proximity) * 9.5) / Math.max(14, distance);
      node.style.transform = `translate(${(x * strength).toFixed(2)}px, ${(y * strength).toFixed(2)}px)`;
    };

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateRect) : null;
    observer?.observe(svg);
    window.addEventListener("resize", updateRect, { passive: true });
    window.addEventListener("scroll", updateRect, { passive: true, capture: true });
    window.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerleave", reset);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("scroll", updateRect, { capture: true });
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("pointerleave", reset);
      reset();
    };
  }, [reduced, proximity]);

  return (
    <svg aria-hidden="true" className={className} width="84" height="84" viewBox="0 0 144 144">
      <image href="/images/virty/head-gaze.webp" width="144" height="144" />
      <g ref={eyes} className="virty-launcher-gaze" fill="#1d3557">
        <g className="virty-launcher-eyes">
          <ellipse cx="56" cy="84" rx="6.4" ry="9" />
          <ellipse cx="87" cy="84" rx="6.4" ry="9" />
          <circle cx="54" cy="81" r="1.7" fill="white" />
          <circle cx="85" cy="81" r="1.7" fill="white" />
        </g>
      </g>
    </svg>
  );
}
