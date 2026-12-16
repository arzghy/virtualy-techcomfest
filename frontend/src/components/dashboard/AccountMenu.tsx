"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HelpCircle, LogOut, Receipt, ScanLine, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface AccountMenuProps {
  name: string;
  email: string | null;
  initials: string;
  signingOut: boolean;
  onSignOut: () => void;
  onStartTour?: () => void;
  /** "rail" = di dalam strip biru; "floating" = melayang di atas peta. */
  variant?: "rail" | "floating";
}

/** Avatar bulat di kanan atas; nama, email, dan aksi akun muncul di dropdown. */
export function AccountMenu({
  name,
  email,
  initials,
  signingOut,
  onSignOut,
  onStartTour,
  variant = "rail",
}: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Menu akun"
        title="Akun"
        className={cn(
          "grid size-9 place-items-center rounded-full font-display text-sm font-semibold ring-1 transition-colors",
          variant === "floating"
            ? "bg-primary text-white ring-white/70 shadow-[0_6px_18px_rgba(9,20,38,0.28)] hover:bg-primary-hover"
            : "bg-canvas-soft text-ink ring-line hover:bg-white/25",
        )}
      >
        {initials || "V"}
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Akun"
          className="account-menu absolute right-0 top-[calc(100%+10px)] z-30 w-64 overflow-hidden rounded-xl border border-line bg-canvas text-ink shadow-[0_18px_44px_rgba(9,20,38,0.28)]"
        >
          <div className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-canvas-soft font-display text-sm font-semibold">
              {initials || "V"}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{name}</p>
              <p className="truncate text-xs text-muted">{email ?? "Email tidak tersedia"}</p>
            </div>
          </div>
          <div className="p-2">
            <Link
              href="/profile"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-canvas-soft"
            >
              <User className="size-4" strokeWidth={1.6} aria-hidden="true" />
              Profil
            </Link>
            <Link
              href="/pesanan"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-canvas-soft"
            >
              <Receipt className="size-4" strokeWidth={1.6} aria-hidden="true" />
              Pesanan & voucher
            </Link>
            <Link
              href="/dashboard/voucher"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors hover:bg-canvas-soft"
            >
              <ScanLine className="size-4" strokeWidth={1.6} aria-hidden="true" />
              Tukar voucher
            </Link>
            {onStartTour ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onStartTour();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-canvas-soft"
              >
                <HelpCircle className="size-4" strokeWidth={1.6} aria-hidden="true" />
                Panduan dashboard
              </button>
            ) : null}
            <button
              type="button"
              role="menuitem"
              onClick={onSignOut}
              disabled={signingOut}
              className="mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-danger transition-colors hover:bg-canvas-soft disabled:opacity-50"
            >
              <LogOut className="size-4" strokeWidth={1.6} aria-hidden="true" />
              {signingOut ? "Keluar…" : "Log out"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}