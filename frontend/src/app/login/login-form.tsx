"use client";

import { useState } from "react";
import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(initialError);

  async function handleGoogleLogin() {
    setIsLoading(true);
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
      setIsLoading(false);
    }
  }

  return (
    <div className="w-full">
      {error ? (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 border-l-2 border-danger bg-surface px-4 py-3 text-sm leading-6 text-danger"
        >
          <CircleAlert className="mt-1 size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <p>{error}</p>
        </div>
      ) : null}

      <Button
        size="lg"
        isLoading={isLoading}
        onClick={handleGoogleLogin}
        className="w-full"
      >
        {!isLoading ? <GoogleMark /> : null}
        {isLoading ? "Menghubungkan ke Google" : "Masuk dengan Google"}
      </Button>

      <p className="mt-5 text-pretty text-xs leading-5 text-navy dark:text-ice">
        Dengan melanjutkan, Anda menggunakan akun Google untuk autentikasi aman
        melalui Supabase. Virtualy tidak meminta atau menyimpan kata sandi Google Anda.
      </p>
    </div>
  );
}
