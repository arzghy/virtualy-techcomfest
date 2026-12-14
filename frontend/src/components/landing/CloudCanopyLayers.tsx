// Lapisan 11 awan multi-kedalaman dan kabut lembut untuk selubung transisi toko 3D yang mulus.
"use client";

import { CloudBank } from "./CloudBank";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function CloudCanopyLayers({
  dark,
  easedProgress,
  portalOpen,
}: {
  dark: boolean;
  easedProgress: number;
  portalOpen: number;
}) {
  const farY = easedProgress * 110;
  const farOpacity = (dark ? 0.78 : 0.94) * (1 - clamp((easedProgress - 0.36) / 0.32));

  const midSpread = easedProgress * 108;
  const midY = easedProgress * 28;
  const midScale = 1 + easedProgress * 0.58;
  const midTilt = easedProgress * 4.5;
  const midOpacity = (dark ? 0.9 : 0.98) * (1 - clamp((easedProgress - 0.44) / 0.3));

  const foreSpread = easedProgress * 128;
  const foreY = easedProgress * 112;
  const foreScale = 1 + easedProgress * 0.82;
  const foreTilt = easedProgress * 6;
  const foreOpacity = clamp(1 - (easedProgress - 0.48) / 0.28);

  const mistOpacity = (1 - portalOpen) * foreOpacity;

  return (
    <>
      {/* Kabut dasar lembut agar celah antargumpalan awan menyatu mulus */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[18]"
        style={{
          opacity: mistOpacity,
          background: dark
            ? "linear-gradient(180deg, transparent 30%, rgba(20, 27, 39, 0.48) 54%, rgba(24, 32, 46, 0.9) 82%, #1b212d 100%)"
            : "linear-gradient(180deg, transparent 32%, rgba(232, 244, 251, 0.52) 54%, rgba(244, 250, 253, 0.92) 82%, #e6f3fa 100%)",
        }}
      />

      {/* Lapisan Jauh (2 awan): cakrawala bawah & kanopi tipis atas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        style={{ opacity: farOpacity }}
      >
        <div
          className="absolute inset-x-0 bottom-[-4%] flex justify-center will-change-transform"
          style={{ transform: `translate3d(0, ${farY}px, 0) scale(${1 + easedProgress * 0.42})` }}
        >
          <CloudBank dark={dark} variant="wide" className="w-[136vw] max-w-[1620px] min-w-[820px]" />
        </div>
        <div
          className="absolute left-1/2 top-[-16%] w-[96vw] max-w-[1100px] min-w-[460px] -translate-x-1/2 will-change-transform"
          style={{
            transform: `translate3d(-50%, -${farY * 0.85}px, 0) scale(${1 + easedProgress * 0.35})`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full rotate-180 opacity-75" />
        </div>
      </div>

      {/* Lapisan Tengah (4 awan): sudut atas & sisi tengah menyapu keluar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        style={{ opacity: midOpacity }}
      >
        <div
          className="absolute left-[-10%] top-[10%] w-[52vw] max-w-[580px] min-w-[280px] will-change-transform"
          style={{
            transform: `translate3d(-${midSpread * 0.9}%, -${midY * 0.5}px, 0) scale(${midScale}) rotate(-${midTilt}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full opacity-85" />
        </div>
        <div
          className="absolute right-[-10%] top-[8%] w-[54vw] max-w-[600px] min-w-[280px] will-change-transform"
          style={{
            transform: `translate3d(${midSpread * 0.9}%, -${midY * 0.5}px, 0) scale(${midScale}) rotate(${midTilt}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full -scale-x-100 opacity-85" />
        </div>
        <div
          className="absolute left-[4%] top-[34%] hidden w-[38vw] max-w-[440px] sm:block will-change-transform"
          style={{
            transform: `translate3d(-${midSpread * 1.1}%, ${midY * 0.35}px, 0) scale(${midScale * 0.92}) rotate(-${midTilt * 0.6}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full opacity-45" />
        </div>
        <div
          className="absolute right-[4%] top-[32%] hidden w-[38vw] max-w-[440px] sm:block will-change-transform"
          style={{
            transform: `translate3d(${midSpread * 1.1}%, ${midY * 0.35}px, 0) scale(${midScale * 0.92}) rotate(${midTilt * 0.6}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full -scale-x-100 opacity-45" />
        </div>
        <div
          className="absolute bottom-[16%] left-[-14%] w-[68vw] max-w-[740px] min-w-[340px] will-change-transform"
          style={{
            transform: `translate3d(-${midSpread}%, ${midY}px, 0) scale(${midScale}) rotate(-${midTilt}deg)`,
          }}
        >
          <div className="cloud-drift-left">
            <CloudBank dark={dark} variant="puffy" className="w-full" />
          </div>
        </div>
        <div
          className="absolute bottom-[14%] right-[-14%] w-[70vw] max-w-[760px] min-w-[340px] will-change-transform"
          style={{
            transform: `translate3d(${midSpread}%, ${midY * 0.9}px, 0) scale(${midScale}) rotate(${midTilt}deg)`,
          }}
        >
          <div className="cloud-drift-right">
            <CloudBank dark={dark} variant="puffy" className="w-full -scale-x-100" />
          </div>
        </div>
      </div>

      {/* Lapisan Depan (5 awan): selubung penuh di area tengah & bawah yang tersibak lebar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
        style={{ opacity: foreOpacity }}
      >
        <div
          className="absolute bottom-[4%] left-[-6%] w-[62vw] max-w-[680px] min-w-[340px] will-change-transform"
          style={{
            transform: `translate3d(-${foreSpread * 0.85}%, ${foreY * 0.65}px, 0) scale(${foreScale * 0.94}) rotate(-${foreTilt * 0.7}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full" />
        </div>
        <div
          className="absolute bottom-[3%] right-[-6%] w-[64vw] max-w-[700px] min-w-[340px] will-change-transform"
          style={{
            transform: `translate3d(${foreSpread * 0.85}%, ${foreY * 0.65}px, 0) scale(${foreScale * 0.94}) rotate(${foreTilt * 0.7}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="wispy" className="w-full -scale-x-100" />
        </div>
        <div
          className="absolute bottom-[-8%] left-[-12%] w-[78vw] max-w-[840px] min-w-[380px] will-change-transform"
          style={{
            transform: `translate3d(-${foreSpread}%, ${foreY}px, 0) scale(${foreScale}) rotate(-${foreTilt}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="puffy" className="w-full" />
        </div>
        <div
          className="absolute bottom-[-10%] right-[-12%] w-[80vw] max-w-[860px] min-w-[380px] will-change-transform"
          style={{
            transform: `translate3d(${foreSpread}%, ${foreY}px, 0) scale(${foreScale}) rotate(${foreTilt}deg)`,
          }}
        >
          <CloudBank dark={dark} variant="puffy" className="w-full -scale-x-100" />
        </div>
        <div
          className="absolute bottom-[-16%] left-1/2 w-[96vw] max-w-[1040px] min-w-[460px] -translate-x-1/2 will-change-transform"
          style={{
            transform: `translate3d(-50%, ${foreY * 2.15}px, 0) scale(${1 + easedProgress * 0.45})`,
          }}
        >
          <CloudBank dark={dark} variant="wide" className="w-full" />
        </div>
      </div>
    </>
  );
}
