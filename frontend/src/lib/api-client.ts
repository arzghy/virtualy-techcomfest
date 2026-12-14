import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** `true` bila data toko dan produk dibaca dari Go API; `false` berarti prototipe localStorage. */
export function isApiEnabled(): boolean {
  return API_URL !== "";
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function accessToken(): Promise<string> {
  if (hasSupabaseConfig()) {
    try {
      const { data } = await createClient().auth.getSession();
      if (data.session?.access_token) return data.session.access_token;
    } catch {
      // Ditangani di bawah sebagai sesi yang tidak tersedia.
    }
  }
  throw new ApiError("Sesi masuk tidak ditemukan. Masuk ulang lalu coba lagi.", 401);
}

/**
 * POST terautentikasi yang mengembalikan Response mentah untuk streaming (SSE).
 * Pemanggil membaca body bertahap; error non-2xx dilempar sebagai ApiError.
 */
export async function apiStream(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: "text/event-stream",
    "Content-Type": "application/json",
    Authorization: `Bearer ${await accessToken()}`,
  };
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
      signal,
    });
  } catch {
    throw new ApiError("Server Virtualy tidak dapat dihubungi. Periksa koneksi lalu coba lagi.", 0);
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const apiMessage =
      isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
        ? payload.error.message
        : null;
    throw new ApiError(apiMessage ?? `Permintaan gagal (HTTP ${response.status}).`, response.status);
  }
  return response;
}

/**
 * Permintaan terautentikasi yang menjawab berkas biner (mis. video MP4).
 * Galat non-2xx tetap dibaca dari body JSON `{ error: { message } }`.
 */
export async function apiBinary(path: string, init: { method?: string; signal?: AbortSignal } = {}): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      method: init.method ?? "POST",
      headers: { Authorization: `Bearer ${await accessToken()}` },
      cache: "no-store",
      signal: init.signal,
    });
  } catch {
    throw new ApiError("Server Virtualy tidak dapat dihubungi. Periksa koneksi lalu coba lagi.", 0);
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const apiMessage =
      isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
        ? payload.error.message
        : null;
    throw new ApiError(apiMessage ?? `Permintaan gagal (HTTP ${response.status}).`, response.status);
  }
  return response.blob();
}

export async function apiRequest(
  path: string,
  init: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<unknown> {
  const headers: Record<string, string> = { Accept: "application/json" };
  // FormData (unggah suara) diberi Content-Type multipart oleh browser sendiri.
  const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  if (init.auth) headers.Authorization = `Bearer ${await accessToken()}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : isForm ? (init.body as FormData) : JSON.stringify(init.body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Server Virtualy tidak dapat dihubungi. Periksa koneksi lalu coba lagi.", 0);
  }

  if (response.status === 204) return null;
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const apiMessage =
      isRecord(payload) && isRecord(payload.error) && typeof payload.error.message === "string"
        ? payload.error.message
        : null;
    throw new ApiError(apiMessage ?? `Permintaan gagal (HTTP ${response.status}).`, response.status);
  }
  return payload;
}
