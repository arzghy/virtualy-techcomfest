/** Efek spotlight radial mengikuti kursor pada visual produk (terinspirasi MengTo reveal-hover-effect). */
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function SpotlightRevealFrame({
  src,
  alt,
  baseFilter,
  overlayFilter,
  radius = 220,
  className = "",
  children,
}: {
  src: string;
  alt: string;
  baseFilter: string;
  overlayFilter: string;
  radius?: number;
  className?: string;
  children?: ReactNode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const stateRef = useRef({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    r: 0,
    tr: 0,
    raf: 0,
  });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;

    const tick = () => {
      const s = stateRef.current;
      s.x += (s.tx - s.x) * 0.1;
      s.y += (s.ty - s.y) * 0.1;
      s.r += (s.tr - s.r) * 0.14;

      el.style.setProperty("--spot-x", `${s.x.toFixed(1)}px`);
      el.style.setProperty("--spot-y", `${s.y.toFixed(1)}px`);
      el.style.setProperty("--spot-r", `${s.r.toFixed(1)}px`);

      const moving =
        Math.abs(s.tx - s.x) > 0.35 ||
        Math.abs(s.ty - s.y) > 0.35 ||
        Math.abs(s.tr - s.r) > 0.35;

      if (moving || s.tr > 0) {
        s.raf = window.requestAnimationFrame(tick);
      } else {
        s.raf = 0;
        setActive(false);
      }
    };

    const ensureLoop = () => {
      if (!stateRef.current.raf) {
        stateRef.current.raf = window.requestAnimationFrame(tick);
      }
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      if (document.documentElement.dataset.motion === "reduced") return;
      const rect = el.getBoundingClientRect();
      const nx = event.clientX - rect.left;
      const ny = event.clientY - rect.top;
      const s = stateRef.current;
      if (s.tr === 0) {
        s.x = nx;
        s.y = ny;
      }
      s.tx = nx;
      s.ty = ny;
      s.tr = radius;
      setActive(true);
      ensureLoop();
    };

    const onLeave = () => {
      stateRef.current.tr = 0;
      ensureLoop();
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      if (stateRef.current.raf) window.cancelAnimationFrame(stateRef.current.raf);
    };
  }, [radius]);

  return (
    <div
      ref={boxRef}
      data-active={active ? "true" : "false"}
      className={`spotlight-reveal relative overflow-hidden ${className}`}
    >
      <img
        src={src}
        alt={alt}
        style={{ filter: baseFilter }}
        className="block size-full object-cover transition-[filter] duration-200"
      />
      <img
        src={src}
        alt=""
        aria-hidden="true"
        style={{ filter: overlayFilter }}
        className="spotlight-reveal__overlay pointer-events-none absolute inset-0 block size-full object-cover transition-[filter] duration-200"
      />
      {children}
    </div>
  );
}
