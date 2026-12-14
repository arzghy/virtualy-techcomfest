/** Hook visibilitas elemen berbasis IntersectionObserver dan status tab aktif untuk menghemat GPU. */
"use client";

import { useEffect, useRef, useState } from "react";

interface InViewOptions {
  rootMargin?: string;
  threshold?: number;
}

export function useInViewVisibility(options?: InViewOptions) {
  const ref = useRef<HTMLDivElement>(null);
  const [inViewport, setInViewport] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);

  const rootMargin = options?.rootMargin ?? "120px 0px";
  const threshold = options?.threshold ?? 0.01;

  useEffect(() => {
    const syncVisibility = () => {
      setTabVisible(document.visibilityState !== "hidden");
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInViewport(true);
      setHasEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        const intersecting = Boolean(entry?.isIntersecting);
        setInViewport(intersecting);
        if (intersecting) {
          setHasEntered(true);
        }
      },
      { rootMargin, threshold },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin, threshold]);

  return {
    ref,
    isVisible: inViewport && tabVisible,
    hasEntered,
  };
}
