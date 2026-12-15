"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/components/theme-provider";

export function ThemeToggle({ className }: { className?: string }) {
  const { mounted, resolvedTheme, setTheme } = useTheme();

  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
  const label = !mounted
    ? "Ganti warna tampilan"
    : `Gunakan mode ${nextTheme === "dark" ? "gelap" : "terang"}`;

  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label={label}
      title={label}
      onClick={() => setTheme(nextTheme)}
    >
      {!mounted ? (
        <Monitor className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
      ) : resolvedTheme === "dark" ? (
        <Sun className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
      ) : (
        <Moon className="size-[18px]" strokeWidth={1.7} aria-hidden="true" />
      )}
    </Button>
  );
}
