import type { SupabaseClient } from "@supabase/supabase-js";

const BLOCKED_PREFIXES = ["/login", "/register", "/auth"];

/**
 * Validasi path tujuan redirect agar hanya mengarah ke route internal yang aman
 * (mencegah open redirect seperti `//evil.com` atau loop kembali ke halaman auth).
 */
export function sanitizeRedirectPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, "http://virtualy.local");
    if (parsed.origin !== "http://virtualy.local") return null;
    const pathname = parsed.pathname;
    if (BLOCKED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return null;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");

/** Daftar toko publik dari Go API (tabel `stores` tidak bisa dibaca langsung lewat Supabase REST). */
async function ownsStoreViaApi(userId: string): Promise<boolean> {
  const response = await fetch(`${API_URL}/api/v1/stores?limit=500`, {
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) return false;
  const body: unknown = await response.json();
  const stores = (body as { stores?: unknown }).stores;
  return Array.isArray(stores) && stores.some((store) => (store as { owner_id?: unknown })?.owner_id === userId);
}

/**
 * Cek apakah pengguna sudah memiliki minimal satu toko.
 * Gagal jaringan / tabel belum siap mengembalikan `false` agar alur login tidak terblokir.
 */
export async function checkUserHasStore(
  supabase: SupabaseClient,
  userId: string,
): Promise<boolean> {
  if (API_URL) {
    try {
      return await ownsStoreViaApi(userId);
    } catch {
      return false;
    }
  }
  try {
    const { count, error } = await supabase
      .from("stores")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", userId);

    if (error) return false;
    return (count ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Tentukan tujuan setelah autentikasi (Opsi 1 — Role & Intent-aware):
 * 1. Jika ada tujuan asal (`?next=...`) yang valid, kembali ke halaman tersebut.
 * 2. Jika user sudah memiliki toko (pemilik toko), arahkan langsung ke `/dashboard`.
 * 3. Jika user pencari toko / akun baru, arahkan ke landing page (`/?entered=1`)
 *    dengan splash dilewati sekali agar navbar `[Dashboard]` + `[Profil]` langsung terlihat.
 */
export async function resolvePostAuthPath(
  supabase: SupabaseClient,
  userId: string,
  requestedNext?: string | null,
): Promise<string> {
  const safeNext = sanitizeRedirectPath(requestedNext);
  if (safeNext) return safeNext;

  const hasStore = await checkUserHasStore(supabase, userId);
  return hasStore ? "/dashboard" : "/?entered=1";
}
