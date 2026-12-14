import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { sanitizeRedirectPath } from "@/lib/auth-redirect";
import { getSupabaseConfig, hasSupabaseConfig } from "@/lib/supabase/config";

const PROTECTED_ROOTS = ["/dashboard", "/pesanan", "/profile"];
const AUTH_PAGES = ["/login", "/register"];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_ROOTS.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

function redirectToLogin(request: NextRequest, error?: string) {
  const loginUrl = request.nextUrl.clone();
  const intended = sanitizeRedirectPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  if (error) loginUrl.searchParams.set("error", error);
  if (intended) loginUrl.searchParams.set("next", intended);
  return NextResponse.redirect(loginUrl);
}

export async function updateSession(request: NextRequest) {
  if (!hasSupabaseConfig()) {
    return isProtectedPath(request.nextUrl.pathname)
      ? redirectToLogin(request, "config")
      : NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseConfig();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  try {
    // getUser memvalidasi token ke Supabase daripada sekadar mempercayai cookie.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && isProtectedPath(request.nextUrl.pathname)) {
      return redirectToLogin(request);
    }

    if (user && isAuthPage(request.nextUrl.pathname) && !request.nextUrl.searchParams.get("error")) {
      const requestedNext = sanitizeRedirectPath(
        request.nextUrl.searchParams.get("next") ?? request.nextUrl.searchParams.get("redirect"),
      );
      const targetUrl = request.nextUrl.clone();
      const destination = requestedNext ?? "/dashboard";
      const parsed = new URL(destination, request.nextUrl.origin);
      targetUrl.pathname = parsed.pathname;
      targetUrl.search = parsed.search;
      return NextResponse.redirect(targetUrl);
    }
  } catch {
    if (isProtectedPath(request.nextUrl.pathname)) {
      return redirectToLogin(request, "session");
    }
  }

  // Halaman terautentikasi tidak boleh di-cache browser/proxy: tombol back
  // setelah logout harus memuat ulang dan melewati middleware, bukan
  // menampilkan salinan lama dari cache.
  if (isProtectedPath(request.nextUrl.pathname)) {
    supabaseResponse.headers.set("Cache-Control", "no-store, max-age=0");
  }

  return supabaseResponse;
}
