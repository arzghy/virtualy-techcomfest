import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig, hasSupabaseConfig } from "@/lib/supabase/config";

function isProtectedPath(pathname: string): boolean {
  return ["/dashboard", "/pesanan", "/profile"].some((root) => pathname === root || pathname.startsWith(`${root}/`));
}

function redirectToLogin(request: NextRequest, error?: string) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  if (error) loginUrl.searchParams.set("error", error);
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
    // getUser validates the token with Supabase instead of trusting cookie data.
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user && isProtectedPath(request.nextUrl.pathname)) {
      return redirectToLogin(request);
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
