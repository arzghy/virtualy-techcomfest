import { MAX_DURATION_MS, MIN_DURATION_MS, RecorderError } from "./VoiceRecorder";

// Tipe minimal Web Speech API; konstrukturnya belum ada di lib.dom TypeScript.
interface SpeechAlternative {
  transcript: string;
}
interface SpeechResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternative;
}
interface SpeechResultList {
  length: number;
  [index: number]: SpeechResult;
}
interface SpeechResultEvent extends Event {
  resultIndex: number;
  results: SpeechResultList;
}
interface SpeechErrorEvent extends Event {
  error: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function recognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/** true bila browser mendukung Web Speech API (Chrome/Edge/Safari terbaru). */
export function isWebSpeechSupported(): boolean {
  return recognitionCtor() !== null;
}

/**
 * Fallback STT tanpa server: pengenalan suara bawaan browser (Web Speech API).
 * Dipakai bila GROQ_API_KEY kosong atau transkripsi server gagal. Audio tidak
 * pernah menyentuh backend; hasil teks dikembalikan langsung saat berhenti.
 */
export class WebSpeechRecorder {
  private recognition: SpeechRecognitionLike | null = null;
  private startedAt = 0;
  private limitTimer = 0;
  private finals: string[] = [];
  private interim = "";
  private active = false;
  private released = false;
  private stopping = false;
  private fatal: RecorderError | null = null;
  private endResolve: (() => void) | null = null;
  private startReject: ((reason: RecorderError) => void) | null = null;

  constructor(private readonly onAutoStop: () => void) {}

  /** Tetap true sampai stop()/cancel() dipanggil, walau browser sudah mengakhiri sesi. */
  get recording(): boolean {
    return this.recognition !== null && !this.released;
  }

  elapsedMs(): number {
    return this.recording ? performance.now() - this.startedAt : 0;
  }

  /** Web Speech tidak membuka stream audio ke halaman; gelombang hanya hiasan. */
  level(): number {
    return this.recording ? 0.14 + 0.1 * Math.sin(performance.now() / 180) : 0;
  }

  async start(): Promise<void> {
    const Ctor = recognitionCtor();
    if (!Ctor) throw new RecorderError("Browser ini belum mendukung pengenalan suara. Ketik pesanmu saja, ya.");
    const recognition = new Ctor();
    this.recognition = recognition;
    recognition.lang = "id-ID";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          this.finals.push(transcript);
          this.interim = "";
        } else {
          this.interim = transcript;
        }
      }
    };
    recognition.onerror = (event) => {
      const message =
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Izin mikrofon ditolak. Izinkan mikrofon di pengaturan browser untuk bicara dengan Virty."
          : event.error === "audio-capture"
            ? "Mikrofon tidak ditemukan di perangkat ini."
            : event.error === "network"
              ? "Pengenalan suara browser butuh koneksi internet. Periksa jaringanmu, atau ketik pesanmu saja."
              : null;
      if (!message) return; // no-speech/aborted: biarkan sesi berakhir alami
      this.fatal = new RecorderError(message);
      if (this.startReject) {
        this.startReject(this.fatal);
        this.startReject = null;
      }
    };
    recognition.onend = () => {
      this.active = false;
      window.clearTimeout(this.limitTimer);
      const resolve = this.endResolve;
      this.endResolve = null;
      if (resolve) {
        resolve();
        return;
      }
      if (!this.stopping) this.onAutoStop();
    };

    await new Promise<void>((resolve, reject) => {
      this.startReject = reject;
      recognition.onstart = () => {
        this.startReject = null;
        resolve();
      };
      try {
        recognition.start();
      } catch {
        this.startReject = null;
        reject(new RecorderError("Mikrofon tidak dapat dibuka."));
      }
    });
    this.active = true;
    this.startedAt = performance.now();
    this.limitTimer = window.setTimeout(() => this.onAutoStop(), MAX_DURATION_MS);
  }

  /** Menghentikan pengenalan dan mengembalikan teks final yang terkumpul. */
  async stop(): Promise<string> {
    if (!this.recognition || this.released) throw new RecorderError("Rekaman belum dimulai.");
    const duration = performance.now() - this.startedAt;
    if (this.active) {
      this.stopping = true;
      const ended = new Promise<void>((resolve) => {
        this.endResolve = resolve;
      });
      try {
        this.recognition.stop();
      } catch {
        // Sesi sudah berakhir; onend tetap menyelesaikan promise.
      }
      await ended;
    }
    const text = [...this.finals, this.interim].join(" ").replace(/\s+/g, " ").trim();
    const fatal = this.fatal;
    this.release();
    if (fatal) throw fatal;
    if (duration < MIN_DURATION_MS) throw new RecorderError("Rekaman terlalu singkat. Tahan sedikit lebih lama saat bicara.");
    if (!text) throw new RecorderError("Virty tidak mendengar kata apa pun. Coba lagi lebih dekat ke mikrofon.");
    return text;
  }

  /** Membatalkan tanpa mengirim apa pun. */
  cancel() {
    if (this.startReject) {
      this.startReject(new RecorderError("Rekaman dibatalkan."));
      this.startReject = null;
    }
    if (this.recognition && this.active) {
      try {
        this.recognition.abort();
      } catch {
        // sudah tidak aktif
      }
    }
    this.release();
  }

  private release() {
    window.clearTimeout(this.limitTimer);
    if (this.recognition) {
      this.recognition.onstart = null;
      this.recognition.onresult = null;
      this.recognition.onerror = null;
      this.recognition.onend = null;
    }
    this.recognition = null;
    this.released = true;
    this.active = false;
    this.finals = [];
    this.interim = "";
    this.endResolve = null;
    this.startReject = null;
  }
}