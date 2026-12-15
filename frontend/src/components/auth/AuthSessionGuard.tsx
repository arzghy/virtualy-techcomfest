"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

const PROTECTED_ROOTS = ["/dashboard", "/pesanan", "/profile"];

function isProtected(pathname: string): boolean {
  return PROTECTED_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

// AuthSessionGuard menutup celah "tombol back setelah logout":
// 1. bfcache — halaman terautentikasi yang dipulihkan browser dari cache
//    dicek ulang sesinya; tanpa sesi, pengguna dilempar ke /login.
// 2. SIGNED_OUT (mis. logout dari tab lain atau sesi kedaluwarsa) — halaman
//    terproteksi yang sedang terbuka langsung diarahkan ke /login.
// Middleware tetap menjadi penjaga utama untuk navigasi server penuh.
export function AuthSessionGuard() {
  const pathname = usePathname();

  useEffect(() => {
    // Mode lokal tanpa Supabase tidak punya sesi yang perlu dijaga.
    if (!hasSupabaseConfig()) return;
    const supabase = createClient();
    const goLogin = () => {
      if (isProtected(window.location.pathname)) {
        window.location.replace("/login?error=session");
      }
    };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") goLogin();
    });

    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      void supabase.auth.getSession().then(({ data }) => {
        if (!data.session) goLogin();
      });
    };
    window.addEventListener("pageshow", onPageShow);

    return () => {
      subscription.unsubscribe();
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [pathname]);

  return null;
}