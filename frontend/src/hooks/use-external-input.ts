"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const FINE_POINTER_QUERY = "(any-pointer: fine)";
const MODE_STORAGE_KEY = "virtualy-input-mode";

/**
 * Aksesori dianggap dilepas bila tidak ada input darinya selama ini DAN user
 * kembali menyentuh layar. Browser tidak menyediakan event "keyboard dilepas"
 * (WebHID/WebUSB memblokir keyboard), jadi ini heuristik terbaik yang tersedia.
 * 15 detik: cukup lama agar jeda membaca tidak salah dianggap lepas, cukup
 * singkat agar user yang benar-benar mencabut keyboard tidak menunggu lama.
 */
const ACCESSORY_IDLE_MS = 15_000;

/**
 * Mode kontrol manual (Level 3). "auto" = deteksi otomatis; "touch"/"desktop"
 * = pilihan eksplisit user yang mengalahkan deteksi, disimpan di localStorage
 * agar bertahan setelah reload.
 */
export type InputMode = "auto" | "touch" | "desktop";

function isInputMode(value: string | null): value is InputMode {
  return value === "auto" || value === "touch" || value === "desktop";
}

function readStoredMode(): InputMode {
  try {
    const stored = localStorage.getItem(MODE_STORAGE_KEY);
    return isInputMode(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return Boolean(element && (element.isContentEditable || element.closest("input, textarea, select")));
}

export interface ExternalInputState {
  /** true = perlakukan seperti desktop (joystick hilang, panduan WASD tampil). */
  hasExternalInput: boolean;
  mode: InputMode;
  setMode: (mode: InputMode) => void;
}

/**
 * Mendeteksi perangkat sentuh (HP/tablet) yang dipasangi mouse atau keyboard
 * eksternal (Bluetooth/USB), dengan pilihan mode manual sebagai jalan keluar
 * bila deteksi meleset.
 *
 * - Mouse: pasang/lepas terdeteksi real-time lewat media query `any-pointer: fine`.
 *   Bila platform tidak memperbarui query saat mouse dilepas, sentuhan layar
 *   setelah mouse idle > ACCESSORY_IDLE_MS menjadi fallback.
 * - Keyboard: terdeteksi dari keydown fisik pertama di luar elemen input.
 *   "Dilepas" bila user menyentuh layar lagi setelah tidak ada keydown selama
 *   ACCESSORY_IDLE_MS, atau saat tab kembali terlihat (keyboard Bluetooth
 *   biasanya putus ketika layar terkunci). Keydown berikutnya langsung
 *   mengaktifkan mode desktop lagi.
 * - Manual: begitu user memilih "touch"/"desktop", deteksi tidak lagi
 *   menentukan hasil sampai user kembali memilih "auto".
 */
export function useExternalInput(): ExternalInputState {
  const [finePointer, setFinePointer] = useState(false);
  const [keyboardActive, setKeyboardActive] = useState(false);
  const [mouseIdle, setMouseIdle] = useState(false);
  // Mulai dari "auto" agar SSR/hydration konsisten; mode tersimpan dimuat di effect.
  const [mode, setModeState] = useState<InputMode>("auto");
  // Inisialisasi dengan waktu mount (bukan 0) supaya sentuhan pertama tidak
  // langsung dianggap "aksesori sudah idle" pada perangkat yang belum dipakai.
  const lastKeyboardAt = useRef(Date.now());
  const lastMouseAt = useRef(Date.now());

  useEffect(() => {
    setModeState(readStoredMode());
  }, []);

  const setMode = useCallback((next: InputMode) => {
    setModeState(next);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // Penyimpanan penuh/diblokir: pilihan tetap berlaku untuk sesi ini.
    }
    if (next === "auto") {
      // Mulai deteksi dari keadaan bersih saat kembali ke otomatis.
      setKeyboardActive(false);
      setMouseIdle(false);
    }
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia(FINE_POINTER_QUERY);
    const updatePointer = () => {
      setFinePointer(mediaQuery.matches);
      setMouseIdle(false);
    };

    updatePointer();
    mediaQuery.addEventListener("change", updatePointer);

    return () => mediaQuery.removeEventListener("change", updatePointer);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Ketikan di kolom teks (mis. chat Virty) bisa berasal dari keyboard
      // layar; hanya keydown di luar elemen editable yang menandakan keyboard fisik.
      if (!event.isTrusted || isEditableTarget(event.target)) return;
      lastKeyboardAt.current = Date.now();
      setKeyboardActive(true);
    };

    // Keyboard Bluetooth sering putus saat layar terkunci; saat tab kembali
    // terlihat, lupakan status keyboard lama (keydown berikutnya mengaktifkan lagi).
    const onVisibility = () => {
      if (document.visibilityState === "visible") setKeyboardActive(false);
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    const onMouseActivity = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      lastMouseAt.current = Date.now();
      setMouseIdle(false);
    };

    window.addEventListener("pointermove", onMouseActivity, { passive: true });
    window.addEventListener("pointerdown", onMouseActivity, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMouseActivity);
      window.removeEventListener("pointerdown", onMouseActivity);
    };
  }, []);

  useEffect(() => {
    const onTouchActivity = (event: PointerEvent) => {
      if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
      const now = Date.now();
      if (now - lastKeyboardAt.current > ACCESSORY_IDLE_MS) setKeyboardActive(false);
      if (now - lastMouseAt.current > ACCESSORY_IDLE_MS) setMouseIdle(true);
    };

    // Capture: tetap terbaca walau joystick/viewport menghentikan propagasi.
    window.addEventListener("pointerdown", onTouchActivity, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", onTouchActivity, { capture: true });
  }, []);

  const autoDetected = (finePointer && !mouseIdle) || keyboardActive;
  const hasExternalInput = mode === "desktop" ? true : mode === "touch" ? false : autoDetected;

  return { hasExternalInput, mode, setMode };
}