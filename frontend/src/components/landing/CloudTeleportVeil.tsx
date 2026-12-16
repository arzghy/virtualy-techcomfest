/** Dialog layar penuh simulasi toko 3D dan tirai transisi kabut saat berpindah scene. */
"use client";

import dynamic from "next/dynamic";

export const EmbeddedSimulation = dynamic(() => import("./EmbeddedSimulation"), {
  ssr: false,
});

export type TeleportPhase = "idle" | "entering" | "active" | "exiting";

export function CloudTeleportVeil({
  dark,
  phase,
  simMounted,
  veilOpacity,
  loaderProgress,
  onReady,
  onExit,
}: {
  dark: boolean;
  phase: TeleportPhase;
  simMounted: boolean;
  veilOpacity: number;
  loaderProgress: number;
  onReady: () => void;
  onExit: () => void;
}) {
  const veilVisible = phase !== "idle";

  return (
    <>
      {simMounted && (
        <div
          className="fixed inset-0 z-40 h-[100dvh] w-screen overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Simulasi toko virtual 3D Virtualy"
        >
          <EmbeddedSimulation
            onExit={onExit}
            onReady={onReady}
            enforceLandscape
            landscapeGuardVariant="fullscreen"
            tourReady={phase === "active"}
          />
        </div>
      )}

      <div
        aria-hidden={phase === "idle" || phase === "active"}
        className={`teleport-veil pointer-events-none fixed inset-0 z-50 motion-reduce:transition-none ${
          dark ? "teleport-veil--dark" : ""
        } ${
          phase === "active"
            ? "transition-opacity duration-[750ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            : phase === "exiting"
              ? "transition-opacity duration-[380ms] ease-[cubic-bezier(0.23,1,0.32,1)]"
              : "transition-none"
        } ${veilVisible ? "" : "opacity-0"}`}
        style={{
          opacity: veilOpacity,
          background: dark
            ? "radial-gradient(ellipse at 50% 46%, #71869a 0%, #3c5570 48%, #172b46 100%)"
            : "radial-gradient(ellipse at 50% 46%, #dbe7ea 0%, #c4d6dc 48%, #8fabb9 100%)",
        }}
      >
        {phase !== "idle" && (
          <>
            <div aria-hidden="true" className="teleport-veil__vapor teleport-veil__vapor--one" />
            <div aria-hidden="true" className="teleport-veil__vapor teleport-veil__vapor--two" />
            <div className="teleport-loader" role="status" aria-live="polite">
              <p className="teleport-loader__status">
                {phase === "exiting" ? "Kembali ke halaman utama" : "Memasuki toko virtual 3D"}
              </p>
              <div className="teleport-loader__track" aria-hidden="true">
                <div
                  className="teleport-loader__progress"
                  style={{ transform: `scaleX(${loaderProgress})` }}
                />
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
