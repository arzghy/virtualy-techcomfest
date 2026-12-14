"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { mapAuthError } from "@/lib/auth-errors";
import { resolvePostAuthPath } from "@/lib/auth-redirect";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export function LoginForm({
  initialError,
  nextPath,
}: {
  initialError?: string;
  nextPath?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState(initialError);

  const busy = isSubmitting || isGoogleLoading;
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";

  async function handleCredentialLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedEmail = email.trim();

    if (!cleanedEmail || !password) {
      setError("Isi alamat email dan password terlebih dahulu.");
      return;
    }
    if (!cleanedEmail.includes("@")) {
      setError("Masukkan alamat email yang valid (contoh: nama@email.com).");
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
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanedEmail,
        password,
      });

      if (authError) throw authError;

      const target = data.user
        ? await resolvePostAuthPath(supabase, data.user.id, nextPath)
        : nextPath ?? "/?entered=1";

      router.replace(target);
      router.refresh();
    } catch (caughtError) {
      setError(
        mapAuthError(
          caughtError,
          "Email atau password belum cocok. Periksa kembali lalu coba lagi.",
        ),
      );
      setIsSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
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
        label="Lanjutkan dengan Google"
        isLoading={isGoogleLoading}
        disabled={busy}
        onClick={handleGoogleLogin}
      />

      <div className="my-5 flex items-center gap-3.5" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">atau masuk dengan email</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleCredentialLogin} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-sm font-semibold text-ink">
            Email
          </label>
          <input
            id="login-email"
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
          <label htmlFor="login-password" className="block text-sm font-semibold text-ink">
            Password
          </label>
          <div className="relative mt-1.5">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              maxLength={128}
              required
              disabled={busy}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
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

        <button
          type="submit"
          disabled={busy}
          aria-busy={isSubmitting || undefined}
          className="auth-pressable auth-pressable--lift mt-1 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-[0_10px_24px_-8px_rgba(65,105,225,0.55)] hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower disabled:pointer-events-none disabled:opacity-60"
        >
          {isSubmitting ? (
            <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />
          ) : null}
          <span className="auth-btn-label" data-busy={isSubmitting ? "true" : "false"}>
            {isSubmitting ? "Memeriksa akun…" : "Masuk"}
          </span>
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Belum punya akun?{" "}
        <Link
          href={`/register${nextQuery}`}
          className="font-semibold text-primary underline-offset-4 transition-colors duration-150 hover:underline"
        >
          Daftar gratis
        </Link>
      </p>
    </div>
  );
}
