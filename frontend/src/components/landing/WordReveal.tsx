/** Animasi muncul kata per kata bergaya editorial (terinspirasi MengTo staggered-word-reveal). */
"use client";

import { useEffect, useRef, useState } from "react";

export function WordReveal({
  lines,
  staggerMs = 65,
  baseDelayMs = 0,
  immediate = false,
}: {
  lines: readonly string[];
  staggerMs?: number;
  baseDelayMs?: number;
  immediate?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(immediate);

  useEffect(() => {
    if (immediate) {
      const frame = window.requestAnimationFrame(() => setVisible(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2, rootMargin: "0px 0px -8% 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [immediate]);

  let wordIndex = 0;

  return (
    <span ref={ref} className="word-reveal inline" data-visible={visible ? "true" : "false"}>
      {lines.map((line, lineIdx) => {
        const words = line.trim().split(/\s+/);
        return (
          <span key={`${lineIdx}-${line}`} className={lineIdx > 0 ? "block" : "inline"}>
            {words.map((word, idx) => {
              const delay = baseDelayMs + wordIndex * staggerMs;
              wordIndex += 1;
              return (
                <span key={`${lineIdx}-${idx}-${word}`} className="inline-block overflow-visible">
                  <span
                    className="word-reveal__word"
                    style={{ ["--word-delay" as string]: `${delay}ms` }}
                  >
                    {word}
                  </span>
                  {idx < words.length - 1 ? "\u00A0" : null}
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
}
