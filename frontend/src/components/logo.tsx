import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label="Virtualy, kembali ke beranda"
      className={cn(
        "group inline-flex items-center gap-3 rounded-sm text-ink",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-8 place-items-center border border-primary font-display text-lg font-bold text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-white"
      >
        V
      </span>
      <span className="font-display text-2xl font-bold tracking-[-0.035em]">
        Virtualy
      </span>
    </Link>
  );
}
