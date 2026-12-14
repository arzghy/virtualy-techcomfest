// Mata Virty mengikuti pointer terdekat dengan cache ukuran elemen tanpa layout thrash.
import { useEffect, useRef } from "react";

export function VirtyGaze({ reduced }: { reduced: boolean }) {
  const eyes = useRef<SVGGElement>(null);

  useEffect(() => {
    const node = eyes.current;
    const svg = node?.ownerSVGElement;
    if (!node || !svg || reduced || !matchMedia("(pointer: fine)").matches) return;

    let rect = svg.getBoundingClientRect();
    const updateRect = () => {
      rect = svg.getBoundingClientRect();
    };
    const reset = () => node.removeAttribute("transform");

    function follow(event: PointerEvent) {
      if (!node) return;
      const x = event.clientX - rect.left - rect.width / 2;
      const y = event.clientY - rect.top - rect.height * 0.58;
      const distance = Math.hypot(x, y);
      const strength = (Math.max(0, 1 - distance / 320) * 9) / Math.max(15, distance);
      node.setAttribute("transform", `translate(${x * strength} ${y * strength})`);
    }

    window.addEventListener("resize", updateRect, { passive: true });
    window.addEventListener("pointermove", follow, { passive: true });
    document.addEventListener("pointerleave", reset);

    return () => {
      window.removeEventListener("resize", updateRect);
      window.removeEventListener("pointermove", follow);
      document.removeEventListener("pointerleave", reset);
      reset();
    };
  }, [reduced]);

  return (
    <svg aria-hidden="true" className="ask-virty-face" width="72" height="72" viewBox="0 0 144 144">
      <image href="/images/virty/head-gaze.webp" width="144" height="144" />
      <g ref={eyes} fill="#1d3557">
        <g className="ask-virty-eyes">
          <ellipse cx="56" cy="84" rx="6.4" ry="9" />
          <ellipse cx="87" cy="84" rx="6.4" ry="9" />
          <circle cx="54" cy="81" r="1.7" fill="white" />
          <circle cx="85" cy="81" r="1.7" fill="white" />
        </g>
      </g>
    </svg>
  );
}
