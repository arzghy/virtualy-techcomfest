/** Pencahayaan standar low-poly dan penggerak render-on-demand agar scene aktif hanya saat terlihat. */
"use client";

import { useEffect } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { getPalette3D } from "./palette3d";

interface SceneRigProps {
  dark: boolean;
  active?: boolean;
  animate?: boolean;
  mobile?: boolean;
  reducedMotion?: boolean;
  shadows?: boolean;
  keyPosition?: [number, number, number];
}

export function SceneRig({
  dark,
  active = true,
  animate = false,
  mobile = false,
  reducedMotion = false,
  shadows = true,
  keyPosition = [4, 6, 5],
}: SceneRigProps) {
  const palette = getPalette3D(dark);
  const invalidate = useThree((state) => state.invalidate);
  const enableShadows = shadows && !mobile;

  useEffect(() => {
    invalidate();
  }, [dark, active, animate, reducedMotion, invalidate]);

  useFrame(() => {
    if (active && animate && !reducedMotion) {
      invalidate();
    }
  });

  return (
    <>
      <ambientLight color={palette.ambientColor} intensity={palette.ambientIntensity} />
      <hemisphereLight
        args={[palette.hemiSky, palette.hemiGround, palette.hemiIntensity]}
      />
      <directionalLight
        position={keyPosition}
        color={palette.keyColor}
        intensity={palette.keyIntensity}
        castShadow={enableShadows}
        shadow-mapSize={[512, 512]}
        shadow-bias={-0.0005}
      />
    </>
  );
}
