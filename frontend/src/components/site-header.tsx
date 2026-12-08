import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Container } from "@/components/ui/container";

export function SiteHeader({ action }: { action?: ReactNode }) {
  return (
    <header className="border-b border-line">
      <Container className="flex h-20 items-center justify-between gap-6 sm:h-24">
        <Logo />
        <div className="flex items-center gap-2 sm:gap-5">
          {action}
          <ThemeToggle />
        </div>
      </Container>
    </header>
  );
}
