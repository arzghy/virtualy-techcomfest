"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, MailCheck, Store } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { mapAuthError } from "@/lib/auth-errors";
import { resolvePostAuthPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export function RegisterForm({ nextPath }: { nextPath?: string | null }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  const busy = isSubmitting || isGoogleLoading;
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
  const passwordValid = password.length >= 8;

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  async function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedName = fullName.trim();
    const cleanedEmail = email.trim();

    if (cleanedName.length < 2) {
      setError("Masukkan nama lengkap minimal 2 karakter.");
      return;
    }
    if (!cleanedEmail || !cleanedEmail.includes("@")) {
      setError("Masukkan alamat email yang valid (contoh: nama@email.com).");
      return;
    }
    if (password.length < 8) {
      setError("Password harus terdiri dari minimal 8 karakter.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Konfirmasi password belum sama. Periksa kembali ketikan Anda.");
      return;
    }
    if (!hasSupabaseConfig()) {
      setError("Autentikasi Supabase belum dikonfigurasi di frontend/.env.local.");
      return;
    }

    setIsSubmitting(true);
    setError(undefined);

    try {
      const supabase = createClient();
      const emailRedirectTo = `${window.location.origin}/auth/callback${nextQuery}`;

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: cleanedEmail,
        password,
        options: {
          emailRedirectTo,
          data: {
            full_name: cleanedName,
          },
        },
      });

      if (signUpError) throw signUpError;

      // Supabase mengembalikan identities kosong jika email sudah terdaftar saat confirm aktif.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError("Email ini sudah terdaftar. Silakan masuk dengan akun Anda atau lanjutkan via Google.");
        setIsSubmitting(false);
        return;
      }

      if (data.session && data.user) {
        const target = await resolvePostAuthPath(supabase, data.user.id, nextPath);
        router.replace(target);
        router.refresh();
        return;
      }

      setConfirmSentTo(cleanedEmail);
      setResendCooldown(60);
      setIsSubmitting(false);
    } catch (caughtError) {
      setError(
        mapAuthError(
          caughtError,
          "Pendaftaran belum berhasil. Periksa data Anda lalu coba lagi.",
        ),
      );
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignup() {
    if (!hasSupabaseConfig()) {
      setError("Autentikasi Supabase belum dikonfigurasi di frontend/.env.local.");
      return;
    }

    setIsGoogleLoading(true);
    setError(undefined);

    try {
      const supabase = createClient();
      const callbackUrl = `${window.location.origin}/auth/callback${nextQuery}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl,
        },
      });

      if (oauthError) throw oauthError;
    } catch (caughtError) {
      setError(
        mapAuthError(
          caughtError,
          "Google tidak dapat dihubungkan. Periksa koneksi lalu coba lagi.",
        ),
      );
      setIsGoogleLoading(false);
    }
  }

  async function handleResendEmail() {
    if (!confirmSentTo || resendCooldown > 0 || resending) return;
    setResending(true);
    setResendNotice(null);
    setError(undefined);

    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: confirmSentTo,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback${nextQuery}`,
        },
      });

      if (resendError) throw resendError;
      setResendNotice("Tautan konfirmasi baru sudah dikirim ke email Anda.");
      setResendCooldown(60);
    } catch (caughtError) {
      setError(
        mapAuthError(
          caughtError,
          "Gagal mengirim ulang tautan. Coba lagi beberapa saat lagi.",
        ),
      );
    } finally {
      setResending(false);
    }
  }

  if (confirmSentTo) {
    return (
      <div className="auth-confirm-card rounded-2xl border border-line bg-surface p-6 shadow-[0_12px_32px_-12px_rgba(29,53,87,0.12)]">
        <div className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
          <MailCheck className="size-6" strokeWidth={1.8} aria-hidden="true" />
        </div>

        <h3 className="mt-4 font-display text-lg font-bold tracking-[-0.02em] text-ink">
          Cek kotak masuk emailmu
        </h3>
        <p className="mt-2 text-sm leading-6 text-muted">
          Kami sudah mengirim tautan aktivasi ke{" "}
          <strong className="font-semibold text-ink [overflow-wrap:anywhere]">
            {confirmSentTo}
          </strong>
          . Klik tautan tersebut untuk langsung masuk ke Virtualy.
        </p>

        {resendNotice ? (
          <p
            role="status"
            className="mt-4 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs font-medium text-primary"
          >
            {resendNotice}
          </p>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="auth-alert mt-4 flex items-start gap-2.5 rounded-lg border border-danger/40 bg-canvas-soft px-3.5 py-2.5 text-xs leading-5 text-danger"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 [overflow-wrap:anywhere]">{error}</p>
          </div>
        ) : null}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleResendEmail}
            disabled={resendCooldown > 0 || resending}
            className="auth-pressable flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-canvas-soft px-4 text-sm font-semibold text-ink hover:border-cornflower disabled:pointer-events-none disabled:opacity-60"
          >
            {resending ? (
              <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : null}
            <span className="tabular-nums">
              {resendCooldown > 0
                ? `Kirim ulang dalam ${resendCooldown} dtk`
                : "Kirim ulang tautan konfirmasi"}
            </span>
          </button>

          <Link
            href={`/login${nextQuery}`}
            className="auth-pressable flex min-h-[44px] w-full items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Lanjut ke halaman Masuk
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {error ? (
        <div
          role="alert"
          className="auth-alert mb-5 flex items-start gap-3 rounded-xl border border-danger/40 bg-surface px-4 py-3 text-sm leading-6 text-danger shadow-sm"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <p className="min-w-0 break-words [overflow-wrap:anywhere]">{error}</p>
        </div>
      ) : null}

      <GoogleAuthButton
        label="Daftar cepat dengan Google"
        isLoading={isGoogleLoading}
        disabled={busy}
        onClick={handleGoogleSignup}
      />

      <div className="my-5 flex items-center gap-3.5" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">atau daftar dengan email</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleRegister} className="space-y-4" noValidate>
        <div>
          <label htmlFor="register-name" className="block text-sm font-semibold text-ink">
            Nama lengkap
          </label>
          <input
            id="register-name"
            name="full_name"
            type="text"
            autoComplete="name"
            maxLength={80}
            required
            disabled={busy}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Contoh: Nadya Pratama"
            className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted/75 focus:border-primary focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-semibold text-ink">
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            maxLength={254}
            required
            disabled={busy}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            className="mt-1.5 block min-h-[48px] w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted/75 focus:border-primary focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="register-password" className="block text-sm font-semibold text-ink">
              Password
            </label>
            <span
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors duration-150 ${
                passwordValid ? "text-primary" : "text-muted"
              }`}
            >
              {passwordValid ? (
                <Check className="size-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-muted/60"
                />
              )}
              Min. 8 karakter
            </span>
          </div>
          <div className="relative mt-1.5">
            <input
              id="register-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              disabled={busy}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 8 karakter"
              className="block min-h-[48px] w-full rounded-xl border border-line bg-surface py-3 pl-4 pr-12 text-sm text-ink transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted/75 focus:border-primary focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={busy}
              aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
              className="auth-pressable absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower"
            >
              {showPassword ? (
                <EyeOff className="size-4" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Eye className="size-4" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="register-confirm" className="block text-sm font-semibold text-ink">
            Konfirmasi password
          </label>
          <div className="relative mt-1.5">
            <input
              id="register-confirm"
              name="confirm_password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              disabled={busy}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi password"
              className="block min-h-[48px] w-full rounded-xl border border-line bg-surface py-3 pl-4 pr-12 text-sm text-ink transition-[border-color,background-color,box-shadow] duration-150 placeholder:text-muted/75 focus:border-primary focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              disabled={busy}
              aria-label={showConfirm ? "Sembunyikan konfirmasi password" : "Lihat konfirmasi password"}
              className="auth-pressable absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower"
            >
              {showConfirm ? (
                <EyeOff className="size-4" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Eye className="size-4" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Penjelas Opsi 1 secara ringkas: 1 akun untuk cari toko + bisa buka toko di dashboard */}
        <div className="flex items-start gap-2.5 rounded-xl border border-line/80 bg-canvas-soft px-3.5 py-2.5 text-xs leading-5 text-muted">
          <Store className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <p>
            Akun baru langsung bisa mencari butik 3D. Mau membuka toko sendiri? Kamu bisa
            mengaktifkannya kapan saja dari <span className="font-semibold text-ink">Dashboard</span>.
          </p>
        </div>

        <button
          type="submit"
          disabled={busy}
          aria-busy={isSubmitting || undefined}
          className="auth-pressable auth-pressable--lift flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(65,105,225,0.55)] hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower disabled:pointer-events-none disabled:opacity-60"
        >
          {isSubmitting ? (
            <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : null}
          <span className="auth-btn-label" data-busy={isSubmitting ? "true" : "false"}>
            {isSubmitting ? "Membuat akun…" : "Buat Akun"}
          </span>
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Sudah punya akun?{" "}
        <Link
          href={`/login${nextQuery}`}
          className="font-semibold text-primary underline-offset-4 transition-colors duration-150 hover:underline"
        >
          Masuk di sini
        </Link>
      </p>
    </div>
  );
}
