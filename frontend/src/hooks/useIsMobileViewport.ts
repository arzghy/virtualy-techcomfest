/** Hook deteksi layar ponsel agar scene 3D menurunkan jumlah poligon dan menonaktifkan bayangan berat. */
"use client";

import { useEffect, useState } from "react";

export function useIsMobileViewport(breakpoint = 767): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const update = () => setIsMobile(mediaQuery.matches);

    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, [breakpoint]);

  return isMobile;
}
