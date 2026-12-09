"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.32 2.98-7.41Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.7 0 4.97-.9 6.63-2.42l-3.24-2.52c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.6A10 10 0 0 0 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.39 13.89A6.02 6.02 0 0 1 6.07 12c0-.66.11-1.3.32-1.89v-2.6H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.49l3.35-2.6Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.98c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.96 2.99 14.7 2 12 2a10 10 0 0 0-8.96 5.51l3.35 2.6C7.18 7.74 9.39 5.98 12 5.98Z"
      />
    </svg>
  );
}

export function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState(initialError);

  const busy = isSubmitting || isGoogleLoading;

  async function handleCredentialLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const identifier = username.trim();
    if (!identifier || !password) {
      setError("Isi username atau email serta password terlebih dahulu.");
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
      const loginEmail = identifier.includes("@") ? identifier : `${identifier}@virtualy.id`;
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password,
      });

      if (authError) {
        if (!identifier.includes("@")) {
          throw new Error(
            "Username tersebut belum tertaut ke akun email. Masukkan email terdaftar atau masuk dengan Google.",
          );
        }
        throw authError;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Username atau password belum cocok. Periksa kembali lalu coba lagi.",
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
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (oauthError) throw oauthError;
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Google tidak dapat dihubungkan. Periksa koneksi lalu coba lagi.",
      );
      setIsGoogleLoading(false);
    }
  }

  return (
    <div className="w-full">
      {error ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-lg border border-danger bg-canvas-soft px-4 py-3 text-sm leading-6 text-danger"
        >
          <CircleAlert className="mt-1 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <form onSubmit={handleCredentialLogin} className="space-y-5" noValidate>
        <div>
          <label htmlFor="login-username" className="block text-sm font-semibold text-ink">
            Username
          </label>
          <input
            id="login-username"
            name="username"
            type="text"
            autoComplete="username"
            required
            disabled={busy}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username atau email@contoh.id"
            className="mt-2 block w-full rounded-lg border border-line bg-canvas-soft px-4 py-3 text-sm text-ink transition-colors placeholder:text-muted placeholder:opacity-75 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm font-semibold text-ink">
            Password
          </label>
          <div className="relative mt-2">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              disabled={busy}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan password"
              className="block w-full rounded-lg border border-line bg-canvas-soft py-3 pl-4 pr-11 text-sm text-ink transition-colors placeholder:text-muted placeholder:opacity-75 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-cornflower/30 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={busy}
              aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
              className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower"
            >
              {showPassword ? (
                <EyeOff className="size-4" strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Eye className="size-4" strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          disabled={busy}
          className="w-full rounded-lg"
        >
          {isSubmitting ? "Memeriksa akun" : "Masuk"}
        </Button>
      </form>

      <div className="my-6 flex items-center gap-4" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span className="text-xs font-medium text-muted">atau</span>
        <span className="h-px flex-1 bg-line" />
      </div>

      <Button
        variant="secondary"
        size="lg"
        isLoading={isGoogleLoading}
        disabled={busy}
        onClick={handleGoogleLogin}
        className="w-full rounded-lg"
      >
        {!isGoogleLoading ? <GoogleMark /> : null}
        {isGoogleLoading ? "Menghubungkan ke Google" : "Masuk dengan Google"}
      </Button>
    </div>
  );
}
