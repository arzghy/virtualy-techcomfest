"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const DEAD_ZONE = 0.12;

interface TouchJoystickProps {
  /** x = kanan (+) / kiri (-), y = maju (+) / mundur (-); keduanya -1..1. */
  onMove: (x: number, y: number) => void;
  hidden?: boolean;
}

/**
 * Joystick untuk berjalan di butik 3D lewat layar sentuh. Menoleh tetap dengan menggeser
 * layar; komponen ini hanya tampil pada perangkat ber-pointer kasar, dan disembunyikan
 * lagi bila mouse/keyboard eksternal terdeteksi (lihat boutique.css & use-external-input.ts).
 */
export function TouchJoystick({ onMove, hidden = false }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const update = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const base = baseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const radius = Math.max(24, rect.width * 0.36);
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy);
      if (distance > radius) {
        dx = (dx / distance) * radius;
        dy = (dy / distance) * radius;
      }
      setKnob({ x: dx, y: dy });
      const x = dx / radius;
      const y = -dy / radius;
      if (Math.hypot(x, y) < DEAD_ZONE) onMove(0, 0);
      else onMove(x, y);
    },
    [onMove],
  );

  const release = useCallback(() => {
    pointerRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  }, [onMove]);

  useEffect(() => {
    if (hidden) release();
  }, [hidden, release]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) release();
    };
    window.addEventListener("blur", release);
    window.addEventListener("contextmenu", release);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", release);
      window.removeEventListener("contextmenu", release);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [release]);

  return (
    <div
      ref={baseRef}
      className="touch-joystick"
      hidden={hidden}
      role="presentation"
      onPointerDown={(event) => {
        if (pointerRef.current !== null) return;
        pointerRef.current = event.pointerId;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Pointer sudah dilepas sebelum sempat ditangkap; gerakan tetap dibaca dari event ini.
        }
        event.stopPropagation();
        update(event);
      }}
      onPointerMove={(event) => {
        if (event.pointerId === pointerRef.current) update(event);
      }}
      onPointerUp={(event) => {
        if (event.pointerId === pointerRef.current) release();
      }}
      onPointerCancel={(event) => {
        if (event.pointerId === pointerRef.current) release();
      }}
      onLostPointerCapture={(event) => {
        if (event.pointerId === pointerRef.current) release();
      }}
    >
      <span className="touch-joystick__knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
