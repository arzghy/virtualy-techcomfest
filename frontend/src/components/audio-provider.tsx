/** Provider audio latar lounge butik global (Web Audio) agar dapat dikendalikan dari landing maupun Virty AI di semua halaman. */
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

// Progresi akord hangat bergaya butik (Fmaj7 -> Em7 -> Dm9 -> Cmaj9)
const BOUTIQUE_CHORDS: readonly number[][] = [
  [174.61, 220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94, 293.66],
  [146.83, 220.0, 261.63, 329.63],
  [130.81, 196.0, 246.94, 293.66],
];

const BELL_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0];
const CHORD_INTERVAL_MS = 3800;

interface AudioRig {
  ctx: AudioContext;
  master: GainNode;
  bus: GainNode;
}

export interface BoutiqueAudioContextValue {
  playing: boolean;
  start: (fromAutoplay?: boolean) => Promise<boolean>;
  stop: (explicitUser?: boolean) => void;
  toggle: () => void;
  /** Mendaftarkan halaman (seperti landing) yang mendukung auto-play saat masuk. */
  registerAutoplayHost: () => () => void;
}

const BoutiqueAudioContext = createContext<BoutiqueAudioContextValue | null>(null);

export function BoutiqueAudioProvider({ children }: { children: ReactNode }) {
  const [playing, setPlaying] = useState(false);
  const rigRef = useRef<AudioRig | null>(null);
  const schedulerRef = useRef<number | null>(null);
  const stepRef = useRef(0);
  const userPausedRef = useRef(false);
  const explicitStartedRef = useRef(false);

  const ensureRig = useCallback((): AudioRig | null => {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext;
    if (!AudioCtx) return null;
    if (!rigRef.current) {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      const bus = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.36;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.26;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = "lowpass";
      echoFilter.frequency.value = 1500;

      bus.connect(filter);
      filter.connect(master);
      filter.connect(delay);
      delay.connect(echoFilter);
      echoFilter.connect(feedback);
      feedback.connect(delay);
      echoFilter.connect(master);

      rigRef.current = { ctx, master, bus };
    }
    return rigRef.current;
  }, []);

  const triggerChord = useCallback(() => {
    const rig = rigRef.current;
    if (!rig || rig.ctx.state !== "running") return;

    const { ctx, bus } = rig;
    const step = stepRef.current++;
    const chord = BOUTIQUE_CHORDS[step % BOUTIQUE_CHORDS.length];
    const now = ctx.currentTime;

    const playTone = (freq: number, startTime: number, duration: number, peakGain: number) => {
      const fund = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const env = ctx.createGain();
      const harmGain = ctx.createGain();

      fund.type = "sine";
      fund.frequency.setValueAtTime(freq, startTime);
      harmonic.type = "sine";
      harmonic.frequency.setValueAtTime(freq * 2, startTime);
      harmGain.gain.setValueAtTime(0.15, startTime);

      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peakGain, startTime + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      fund.connect(env);
      harmonic.connect(harmGain);
      harmGain.connect(env);
      env.connect(bus);

      fund.start(startTime);
      harmonic.start(startTime);
      fund.stop(startTime + duration + 0.05);
      harmonic.stop(startTime + duration + 0.05);
    };

    // Sub-bass lembut + akord Rhodes yang dipetik perlahan
    playTone(chord[0] * 0.5, now, 3.6, 0.14);
    chord.forEach((freq, idx) => {
      playTone(freq, now + idx * 0.055, 3.45, idx === 0 ? 0.11 : 0.085);
    });

    // Aksen lonceng pentatonik halus di antara pergantian akord
    const bellFreq = BELL_NOTES[(step * 2 + 1) % BELL_NOTES.length];
    playTone(bellFreq, now + 1.45, 2.1, 0.032);
  }, []);

  const clearScheduler = useCallback(() => {
    if (schedulerRef.current !== null) {
      window.clearInterval(schedulerRef.current);
      schedulerRef.current = null;
    }
  }, []);

  const stop = useCallback(
    (explicitUser = true) => {
      if (explicitUser) {
        userPausedRef.current = true;
        explicitStartedRef.current = false;
      }
      clearScheduler();
      const rig = rigRef.current;
      if (rig) {
        const now = rig.ctx.currentTime;
        rig.master.gain.cancelScheduledValues(now);
        rig.master.gain.setValueAtTime(Math.max(0.0001, rig.master.gain.value), now);
        rig.master.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        window.setTimeout(() => {
          if (rigRef.current === rig && schedulerRef.current === null) {
            void rig.ctx.suspend();
          }
        }, 380);
      }
      setPlaying(false);
    },
    [clearScheduler],
  );

  const start = useCallback(
    async (fromAutoplay = false): Promise<boolean> => {
      if (fromAutoplay && userPausedRef.current) return false;
      const rig = ensureRig();
      if (!rig) return false;

      try {
        await rig.ctx.resume();
      } catch {
        return false;
      }

      if (rig.ctx.state !== "running") return false;
      if (!fromAutoplay) {
        userPausedRef.current = false;
        explicitStartedRef.current = true;
      }

      const now = rig.ctx.currentTime;
      rig.master.gain.cancelScheduledValues(now);
      rig.master.gain.setValueAtTime(Math.max(0.0001, rig.master.gain.value), now);
      rig.master.gain.linearRampToValueAtTime(0.14, now + 0.75);

      if (schedulerRef.current === null) {
        triggerChord();
        schedulerRef.current = window.setInterval(triggerChord, CHORD_INTERVAL_MS);
      }

      setPlaying(true);
      return true;
    },
    [ensureRig, triggerChord],
  );

  const toggle = useCallback(() => {
    if (playing) {
      stop(true);
    } else {
      userPausedRef.current = false;
      void start(false);
    }
  }, [playing, start, stop]);

  const registerAutoplayHost = useCallback(() => {
    let active = true;

    const cleanupListeners = () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("click", onGesture);
      window.removeEventListener("keydown", onGesture);
      window.removeEventListener("touchstart", onGesture);
    };

    const onGesture = (event: Event) => {
      if (!active || userPausedRef.current) return;
      if (event.target instanceof Element && event.target.closest("[data-audio-toggle]")) return;
      void start(true).then((started) => {
        if (started) cleanupListeners();
      });
    };

    void start(true).then((started) => {
      if (!active || started) return;
      window.addEventListener("pointerdown", onGesture, { passive: true });
      window.addEventListener("click", onGesture, { passive: true });
      window.addEventListener("keydown", onGesture, { passive: true });
      window.addEventListener("touchstart", onGesture, { passive: true });
    });

    return () => {
      active = false;
      cleanupListeners();
      // Hentikan musik bila sebelumnya hanya berjalan dari auto-play landing.
      if (!explicitStartedRef.current) {
        stop(false);
      }
    };
  }, [start, stop]);

  useEffect(() => {
    return () => {
      clearScheduler();
      if (rigRef.current) {
        void rigRef.current.ctx.close();
        rigRef.current = null;
      }
    };
  }, [clearScheduler]);

  const value = useMemo(
    () => ({ playing, start, stop, toggle, registerAutoplayHost }),
    [playing, start, stop, toggle, registerAutoplayHost],
  );

  return <BoutiqueAudioContext.Provider value={value}>{children}</BoutiqueAudioContext.Provider>;
}

const FALLBACK_AUDIO: BoutiqueAudioContextValue = {
  playing: false,
  start: async () => false,
  stop: () => undefined,
  toggle: () => undefined,
  registerAutoplayHost: () => () => undefined,
};

export function useBoutiqueAudioContext(): BoutiqueAudioContextValue {
  return useContext(BoutiqueAudioContext) ?? FALLBACK_AUDIO;
}
