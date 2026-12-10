import type { NextRequest } from "next/server";
import { relativeRedirect } from "@/lib/relative-redirect";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const providerError = searchParams.get("error");

  if (code && !providerError) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);

      if (!error) {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) return relativeRedirect("/dashboard");
      }
    } catch {
      // The user receives a retryable state instead of a raw OAuth exception.
    }
  }

  return relativeRedirect("/login?error=callback");
}
