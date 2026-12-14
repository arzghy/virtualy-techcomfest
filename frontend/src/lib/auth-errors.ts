/** Terjemahkan pesan galat Supabase Auth ke bahasa Indonesia yang jelas dan aman. */
export function mapAuthError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const lower = raw.toLowerCase();

  if (!lower) return fallback;

  if (lower.includes("invalid login credentials")) {
    return "Email atau password belum cocok. Periksa kembali atau lanjutkan dengan Google.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum terverifikasi. Buka tautan konfirmasi di kotak masuk atau folder spam Anda.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "Email ini sudah terdaftar. Silakan masuk dengan akun Anda atau gunakan Google.";
  }
  if (lower.includes("password should be at least") || lower.includes("weak_password")) {
    return "Password terlalu pendek. Gunakan minimal 8 karakter.";
  }
  if (lower.includes("invalid email") || lower.includes("unable to validate email")) {
    return "Format alamat email belum valid. Periksa kembali penulisan email Anda.";
  }
  if (lower.includes("rate limit") || lower.includes("over_email_send_rate_limit") || lower.includes("too many requests")) {
    return "Terlalu banyak percobaan dalam waktu singkat. Tunggu sebentar lalu coba lagi.";
  }
  if (lower.includes("provider is not enabled")) {
    return "Provider Google belum diaktifkan di pengaturan Authentication Supabase.";
  }
  if (lower.includes("failed to fetch") || lower.includes("network")) {
    return "Koneksi ke server autentikasi terputus. Periksa jaringan lalu coba lagi.";
  }

  return raw || fallback;
}
