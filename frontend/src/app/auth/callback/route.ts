import type { EmailOtpType } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { resolvePostAuthPath, sanitizeRedirectPath } from "@/lib/auth-redirect";
import { relativeRedirect } from "@/lib/relative-redirect";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type");
  const providerError = searchParams.get("error");
  const requestedNext = sanitizeRedirectPath(
    searchParams.get("next") ?? searchParams.get("redirect"),
  );

  if (providerError) {
    const errorCode = providerError === "access_denied" ? "cancelled" : "callback";
    const nextSuffix = requestedNext ? `&next=${encodeURIComponent(requestedNext)}` : "";
    return relativeRedirect(`/login?error=${errorCode}${nextSuffix}`);
  }

  try {
    const supabase = await createClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const target = await resolvePostAuthPath(supabase, user.id, requestedNext);
          return relativeRedirect(target);
        }
      }
    } else if (tokenHash && otpType && ALLOWED_OTP_TYPES.has(otpType as EmailOtpType)) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type: otpType as EmailOtpType,
      });

      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const target = await resolvePostAuthPath(supabase, user.id, requestedNext);
          return relativeRedirect(target);
        }
      }
    }
  } catch {
    // Pengguna mendapat pesan aman yang bisa dicoba ulang alih-alih stack error OAuth mentah.
  }

  const nextSuffix = requestedNext ? `&next=${encodeURIComponent(requestedNext)}` : "";
  return relativeRedirect(`/login?error=callback${nextSuffix}`);
}
