import { LandingExperience } from "@/components/landing/LandingExperience";
import { checkUserHasStore } from "@/lib/auth-redirect";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { extractAuthNavUser, type AuthNavUser } from "@/lib/user-display";

export const dynamic = "force-dynamic";

type HomePageProps = {
  searchParams: Promise<{
    entered?: string | string[];
    "break-ui"?: string | string[];
  }>;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const enteredParam = Array.isArray(params.entered) ? params.entered[0] : params.entered;
  const breakUiParam = Array.isArray(params["break-ui"])
    ? params["break-ui"][0]
    : params["break-ui"];

  let initialUser: AuthNavUser | null = null;

  if (hasSupabaseConfig()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const hasStore = await checkUserHasStore(supabase, user.id);
        initialUser = extractAuthNavUser(user, hasStore);
      }
    } catch {
      initialUser = null;
    }
  }

  const devBreakUi = process.env.NODE_ENV === "development" && breakUiParam === "1";

  return (
    <LandingExperience
      initialUser={initialUser}
      skipSplashInitial={enteredParam === "1"}
      devBreakUi={devBreakUi}
    />
  );
}
