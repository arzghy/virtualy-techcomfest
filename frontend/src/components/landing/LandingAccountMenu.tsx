/** Tombol Dashboard + Dropdown Profil berbasis Floating UI untuk navbar landing saat user sudah login. */
"use client";

import { useState } from "react";
import Link from "next/link";
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  shift,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
  useTransitionStyles,
} from "@floating-ui/react";
import {
  ChevronDown,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Receipt,
  Store,
  User,
} from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getSafeInitials, type AuthNavUser } from "@/lib/user-display";

function UserAvatar({
  user,
  sizeClass = "size-9",
}: {
  user: AuthNavUser;
  sizeClass?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = getSafeInitials(user.name, user.email);
  const showImage = Boolean(user.avatarUrl) && failedUrl !== user.avatarUrl;

  if (showImage) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl!}
        alt=""
        aria-hidden="true"
        onError={() => setFailedUrl(user.avatarUrl)}
        className={`${sizeClass} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#4169e1] to-[#1d3557] font-sans text-[12px] font-bold tracking-[-0.02em] text-white`}
    >
      {initials}
    </span>
  );
}

export function LandingAccountMenu({
  user,
  signingOut,
  onSignOut,
}: {
  user: AuthNavUser;
  signingOut: boolean;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: "bottom-end",
    whileElementsMounted: autoUpdate,
    middleware: [offset(10), flip({ padding: 12 }), shift({ padding: 12 })],
  });

  const click = useClick(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: "menu" });
  const { getReferenceProps, getFloatingProps } = useInteractions([click, dismiss, role]);

  const { isMounted, styles: transitionStyles } = useTransitionStyles(context, {
    duration: reducedMotion ? { open: 120, close: 100 } : { open: 180, close: 135 },
    initial: reducedMotion
      ? { opacity: 0 }
      : { opacity: 0, transform: "scale(0.95) translate3d(0, -4px, 0)" },
    open: reducedMotion
      ? { opacity: 1 }
      : { opacity: 1, transform: "scale(1) translate3d(0, 0, 0)" },
    close: reducedMotion
      ? { opacity: 0 }
      : { opacity: 0, transform: "scale(0.95) translate3d(0, -4px, 0)" },
    common: ({ side }) => ({
      transformOrigin: side === "top" ? "bottom right" : "top right",
      transitionTimingFunction: reducedMotion ? "ease" : "cubic-bezier(0.23, 1, 0.32, 1)",
    }),
  });

  return (
    <div className="flex items-center gap-2">
      {/* Aksi 1-klik sejajar menuju Dashboard (peta toko & kelola toko) */}
      <Link
        href="/dashboard"
        className="vy-btn inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#4169e1] px-4 text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] hover:bg-[#3558c7]"
      >
        <LayoutDashboard className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Dashboard</span>
      </Link>

      {/* Pemicu dropdown profil dengan avatar & indikator buka */}
      <button
        ref={refs.setReference}
        type="button"
        aria-label={`Menu akun ${user.name}`}
        title={user.name}
        className="vy-btn inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 bg-white/15 py-1 pl-1 pr-2.5 text-white backdrop-blur-md hover:border-white/45 hover:bg-white/25"
        {...getReferenceProps()}
      >
        <UserAvatar user={user} sizeClass="size-8" />
        <ChevronDown
          className={`size-3.5 shrink-0 text-white/85 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
            open ? "rotate-180" : "rotate-0"
          }`}
          aria-hidden="true"
        />
      </button>

      {isMounted ? (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1}>
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              className="z-[70]"
              {...getFloatingProps()}
            >
              <div
                style={transitionStyles}
                className="w-[276px] max-w-[calc(100vw-24px)] overflow-hidden rounded-2xl border border-line bg-canvas text-ink shadow-[0_20px_48px_-12px_rgba(11,22,48,0.36)]"
              >
                {/* Header identitas user: tahan nama panjang, email panjang, emoji, dan RTL */}
                <div className="flex items-start gap-3 border-b border-line bg-canvas-soft px-4 py-3.5">
                  <UserAvatar user={user} sizeClass="size-10" />
                  <div className="min-w-0 flex-1">
                    <p
                      dir="auto"
                      title={user.name}
                      className="line-clamp-2 text-sm font-semibold leading-[1.35] text-ink"
                    >
                      {user.name}
                    </p>
                    <p
                      title={user.email ?? undefined}
                      className="mt-0.5 truncate text-xs text-muted"
                    >
                      {user.email ?? "Email tidak tersedia"}
                    </p>
                    <span className="mt-2 inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                      {user.hasStore ? (
                        <>
                          <Store className="size-3 shrink-0" aria-hidden="true" />
                          <span>Pemilik Toko</span>
                        </>
                      ) : (
                        <span>Anggota Virtualy</span>
                      )}
                    </span>
                  </div>
                </div>

                {/* Daftar menu aksi akun */}
                <div className="p-2">
                  <Link
                    href="/dashboard"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-canvas-soft"
                  >
                    <LayoutDashboard className="size-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block leading-tight">Dashboard</span>
                      <span className="block text-[11px] font-normal text-muted">
                        {user.hasStore ? "Kelola toko & peta butik" : "Cari toko 3D atau buka toko"}
                      </span>
                    </span>
                  </Link>

                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-canvas-soft"
                  >
                    <User className="size-4 shrink-0 text-muted" strokeWidth={1.8} aria-hidden="true" />
                    <span>Profil Saya</span>
                  </Link>

                  <Link
                    href="/pesanan"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-canvas-soft"
                  >
                    <Receipt className="size-4 shrink-0 text-muted" strokeWidth={1.8} aria-hidden="true" />
                    <span>Pesanan & Voucher</span>
                  </Link>

                  <div className="my-1.5 h-px bg-line" role="separator" />

                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => {
                      setOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-danger transition-colors duration-150 hover:bg-canvas-soft disabled:pointer-events-none disabled:opacity-50"
                  >
                    {signingOut ? (
                      <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />
                    ) : (
                      <LogOut className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                    )}
                    <span>{signingOut ? "Keluar…" : "Keluar"}</span>
                  </button>
                </div>
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      ) : null}
    </div>
  );
}
