/** Laci navigasi seluler glassmorphism untuk VirtualyHeroGlassNav (mendukung state login & tamu). */
"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LoaderCircle, LogOut, Receipt, Store, User } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { getSafeInitials, type AuthNavUser } from "@/lib/user-display";
import { LANDING_NAV_ITEMS } from "./LandingHeaderControls";

function DrawerAvatar({ user }: { user: AuthNavUser }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initials = getSafeInitials(user.name, user.email);

  if (user.avatarUrl && failedUrl !== user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt=""
        aria-hidden="true"
        onError={() => setFailedUrl(user.avatarUrl)}
        className="size-10 shrink-0 rounded-full object-cover ring-1 ring-white/25"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="grid size-10 shrink-0 place-items-center rounded-full bg-[#4169e1] font-sans text-xs font-bold text-white ring-1 ring-white/25"
    >
      {initials}
    </span>
  );
}

export function VirtualyNavDrawer({
  open,
  onClose,
  user,
  signingOut = false,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  user?: AuthNavUser | null;
  signingOut?: boolean;
  onSignOut?: () => void;
}) {
  const reducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, transform: "scale(0.96) translate3d(0, -6px, 0)" }
          }
          animate={{
            opacity: 1,
            transform: "scale(1) translate3d(0, 0, 0)",
            transition: { duration: reducedMotion ? 0.12 : 0.2, ease: [0.23, 1, 0.32, 1] },
          }}
          exit={
            reducedMotion
              ? { opacity: 0, transition: { duration: 0.1, ease: "easeOut" } }
              : {
                  opacity: 0,
                  transform: "scale(0.96) translate3d(0, -6px, 0)",
                  transition: { duration: 0.14, ease: [0.23, 1, 0.32, 1] },
                }
          }
          style={{ transformOrigin: "top right" }}
          className="mt-2 flex max-h-[calc(100dvh-5.5rem)] flex-col gap-1.5 overflow-y-auto overscroll-contain rounded-2xl border border-white/25 bg-[#101c34]/95 p-4 text-white shadow-2xl backdrop-blur-xl backdrop-saturate-150 md:hidden"
        >
          {user ? (
            <div className="mb-1 flex items-start gap-3 rounded-xl border border-white/15 bg-white/10 p-3">
              <DrawerAvatar user={user} />
              <div className="min-w-0 flex-1">
                <p dir="auto" title={user.name} className="line-clamp-2 text-sm font-semibold leading-[1.35] text-white">
                  {user.name}
                </p>
                <p title={user.email ?? undefined} className="truncate text-xs text-white/70">
                  {user.email ?? "Email tidak tersedia"}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#4169e1]/40 px-2 py-0.5 text-[11px] font-semibold text-[#cfeff2]">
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
          ) : null}

          {LANDING_NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={onClose}
              className="rounded-xl px-3 py-2.5 text-[14.5px] font-semibold text-white/85 transition-colors duration-150 hover:bg-white/15 hover:text-white"
            >
              {item.label}
            </a>
          ))}

          <div className="my-1.5 h-px bg-white/15" />

          {user ? (
            <div className="flex flex-col gap-1.5">
              <Link
                href="/dashboard"
                onClick={onClose}
                className="vy-btn inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#4169e1] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.38)] hover:bg-[#3457c9] active:scale-[0.97]"
              >
                <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
                <span>Buka Dashboard</span>
              </Link>

              <div className="grid grid-cols-2 gap-1.5">
                <Link
                  href="/profile"
                  onClick={onClose}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/90 transition-colors duration-150 hover:bg-white/15"
                >
                  <User className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Profil</span>
                </Link>
                <Link
                  href="/pesanan"
                  onClick={onClose}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white/90 transition-colors duration-150 hover:bg-white/15"
                >
                  <Receipt className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Pesanan</span>
                </Link>
              </div>

              {onSignOut ? (
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold text-[#fda29b] transition-colors duration-150 hover:bg-white/10 disabled:opacity-50"
                >
                  {signingOut ? (
                    <LoaderCircle className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogOut className="size-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{signingOut ? "Keluar…" : "Keluar"}</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <Link
                href="/register"
                onClick={onClose}
                className="vy-btn inline-flex min-h-[44px] items-center justify-center rounded-full border border-white/30 bg-white/10 px-4 text-[14px] font-semibold text-white hover:bg-white/20 active:scale-[0.97]"
              >
                Daftar
              </Link>
              <Link
                href="/login"
                onClick={onClose}
                className="vy-btn inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#4169e1] px-4 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(65,105,225,0.32)] hover:bg-[#3457c9] active:scale-[0.97]"
              >
                Masuk
              </Link>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
