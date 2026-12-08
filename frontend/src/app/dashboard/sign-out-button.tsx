"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string>();

  async function handleSignOut() {
    setIsLoading(true);
    setError(undefined);

    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;

      router.replace("/login");
      router.refresh();
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : "Sesi belum dapat ditutup. Coba lagi.",
      );
      setIsLoading(false);
    }
  }

  return (
    <div>
      <Button
        variant="secondary"
        isLoading={isLoading}
        onClick={handleSignOut}
      >
        {!isLoading ? (
          <LogOut className="size-4" strokeWidth={1.8} aria-hidden="true" />
        ) : null}
        {isLoading ? "Menutup sesi" : "Keluar"}
      </Button>
      {error ? (
        <p role="alert" className="mt-3 max-w-sm text-sm leading-6 text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
