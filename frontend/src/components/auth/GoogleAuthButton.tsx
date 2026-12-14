"use client";

import { LoaderCircle } from "lucide-react";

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

export function GoogleAuthButton({
  label,
  loadingLabel = "Menghubungkan ke Google…",
  isLoading,
  disabled,
  onClick,
}: {
  label: string;
  loadingLabel?: string;
  isLoading: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={isLoading || undefined}
      className="auth-pressable auth-pressable--lift flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-surface px-5 text-sm font-semibold text-ink shadow-[0_2px_10px_rgba(29,53,87,0.06)] hover:border-cornflower hover:bg-canvas-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower disabled:pointer-events-none disabled:opacity-60"
    >
      {isLoading ? (
        <LoaderCircle className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
      ) : (
        <GoogleMark />
      )}
      <span className="auth-btn-label" data-busy={isLoading ? "true" : "false"}>
        {isLoading ? loadingLabel : label}
      </span>
    </button>
  );
}
