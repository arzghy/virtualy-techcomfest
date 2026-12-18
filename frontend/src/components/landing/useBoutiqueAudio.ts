/** Hook audio latar lounge butik untuk halaman landing (terhubung ke BoutiqueAudioProvider global). */
"use client";

import { useEffect } from "react";
import { useBoutiqueAudioContext } from "@/components/audio-provider";

export function useBoutiqueAudio() {
  const { playing, toggle, registerAutoplayHost } = useBoutiqueAudioContext();

  useEffect(() => registerAutoplayHost(), [registerAutoplayHost]);

  return { playing, toggle };
}
