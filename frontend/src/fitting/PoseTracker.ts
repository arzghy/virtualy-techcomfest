import type { PoseLandmarker } from "@mediapipe/tasks-vision";

/**
 * Versi WASM di CDN wajib sama dengan versi npm `@mediapipe/tasks-vision`
 * yang terpasang (0.10.14) agar API JS dan binary WASM cocok.
 * Jangan pakai @latest: versi JS dan WASM bisa berbeda dan gagal inisialisasi.
 */
const WASM_BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";

/**
 * PoseLandmarker lite (33 landmark, ringan untuk 30–60 FPS).
 * Segmentation mask ON: siluet tubuh dipakai TryOnEngine untuk memotong
 * tepi pakaian agar menyatu dengan badan (tidak terlihat seperti stiker).
 * Semua pemrosesan 100% lokal di browser — tidak ada frame yang dikirim ke server.
 */
export async function createPoseTracker(): Promise<PoseLandmarker> {
  // Dynamic import: modul WASM MediaPipe hanya boleh berjalan di browser, bukan saat SSR.
  const { FilesetResolver, PoseLandmarker: PoseLandmarkerClass } = await import("@mediapipe/tasks-vision");
  const vision = await FilesetResolver.forVisionTasks(WASM_BASE);
  const options = {
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputSegmentationMasks: true,
  };

  try {
    return await PoseLandmarkerClass.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: "GPU" },
      ...options,
    });
  } catch {
    // Beberapa GPU/driver menolak delegate GPU; jatuh ke CPU agar fitur tetap jalan.
    return await PoseLandmarkerClass.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate: "CPU" },
      ...options,
    });
  }
}