export const MIN_DURATION_MS = 500;
export const MAX_DURATION_MS = 60_000;

const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export class RecorderError extends Error {}

export function isRecordingSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

function pickMimeType(): string | undefined {
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Perekam mikrofon untuk Virty. Audio hanya dikirim ke backend setelah
 * pengguna berhenti merekam, dan track mikrofon selalu dimatikan.
 */
export class VoiceRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private levels: Uint8Array<ArrayBuffer> | null = null;
  private limitTimer = 0;

  constructor(private readonly onAutoStop: () => void) {}

  get recording(): boolean {
    return this.recorder?.state === "recording";
  }

  elapsedMs(): number {
    return this.recording ? performance.now() - this.startedAt : 0;
  }

  /** Tingkat suara 0..1 untuk animasi gelombang. */
  level(): number {
    if (!this.analyser || !this.levels) return 0;
    this.analyser.getByteTimeDomainData(this.levels);
    let peak = 0;
    for (const value of this.levels) peak = Math.max(peak, Math.abs(value - 128));
    return Math.min(1, peak / 64);
  }

  async start(): Promise<void> {
    if (!isRecordingSupported()) throw new RecorderError("Browser ini belum mendukung rekaman suara. Ketik pesanmu saja, ya.");
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (reason: unknown) {
      const name = reason instanceof DOMException ? reason.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        throw new RecorderError("Izin mikrofon ditolak. Izinkan mikrofon di pengaturan browser untuk bicara dengan Virty.");
      }
      if (name === "NotFoundError" || name === "OverconstrainedError") {
        throw new RecorderError("Mikrofon tidak ditemukan di perangkat ini.");
      }
      throw new RecorderError("Mikrofon tidak dapat dibuka.");
    }
    const mimeType = pickMimeType();
    this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
    this.chunks = [];
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };
    try {
      this.audioContext = new AudioContext();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 512;
      this.levels = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
      this.audioContext.createMediaStreamSource(this.stream).connect(this.analyser);
    } catch {
      this.analyser = null; // gelombang hanya hiasan; rekaman tetap jalan
    }
    this.recorder.start(250);
    this.startedAt = performance.now();
    this.limitTimer = window.setTimeout(() => this.onAutoStop(), MAX_DURATION_MS);
  }

  /** Menghentikan rekaman dan mengembalikan audionya. */
  async stop(): Promise<Blob> {
    const recorder = this.recorder;
    if (!recorder) throw new RecorderError("Rekaman belum dimulai.");
    const duration = performance.now() - this.startedAt;
    const finished = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    if (recorder.state !== "inactive") recorder.stop();
    await finished;
    const type = recorder.mimeType || "audio/webm";
    this.release();
    if (duration < MIN_DURATION_MS) throw new RecorderError("Rekaman terlalu singkat. Tahan sedikit lebih lama saat bicara.");
    const audio = new Blob(this.chunks, { type: type.split(";")[0] });
    this.chunks = [];
    if (audio.size === 0) throw new RecorderError("Tidak ada suara yang terekam.");
    return audio;
  }

  /** Membatalkan rekaman tanpa mengirim apa pun. */
  cancel() {
    if (this.recorder && this.recorder.state !== "inactive") {
      this.recorder.onstop = null;
      this.recorder.stop();
    }
    this.chunks = [];
    this.release();
  }

  private release() {
    window.clearTimeout(this.limitTimer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.recorder = null;
    void this.audioContext?.close().catch(() => undefined);
    this.audioContext = null;
    this.analyser = null;
    this.levels = null;
  }
}
