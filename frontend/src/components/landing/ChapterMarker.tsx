type ChapterMarkerProps = {
  number: string;
  label: string;
  dark: boolean;
  tone?: "light" | "navy";
  align?: "left" | "right";
};

/**
 * Architectural stitch-route chapter marker inspired by gdgocipb.com's
 * numbered road turns, styled in Virtualy's Royal Blue / Ice / Navy palette.
 */
export function ChapterMarker({
  number,
  label,
  dark,
  tone = "light",
  align = "left",
}: ChapterMarkerProps) {
  const onNavy = tone === "navy";
  const lineColor = onNavy
    ? "text-[#48617e]"
    : dark
      ? "text-[#2d4666]"
      : "text-[#bfd8e0]";

  return (
    <div className="mb-5 flex flex-col gap-3">
      {/* Subtle snaking stitch spine turn */}
      <div
        aria-hidden="true"
        className={`hidden items-center gap-3 sm:flex ${
          align === "right" ? "flex-row-reverse" : "flex-row"
        }`}
      >
        <div className={`stitch-line-h h-[2px] w-16 ${lineColor}`} />
        <span
          className={`size-2 rounded-full ${
            onNavy ? "bg-[#8fcdf3]" : dark ? "bg-[#8fcdf3]" : "bg-[#4169e1]"
          }`}
        />
        <div className={`stitch-line-h h-[2px] flex-1 ${lineColor}`} />
      </div>

      <div className="flex items-center gap-2.5">
        <span
          className={`chapter-badge-box inline-flex size-7 items-center justify-center rounded-[6px] text-[11px] font-bold tabular-nums ${
            onNavy
              ? "bg-[#4169e1] text-white"
              : dark
                ? "bg-[#8fcdf3] text-[#0d1829]"
                : "bg-[#4169e1] text-white"
          }`}
        >
          {number}
        </span>
        <span
          className={`text-[10.5px] font-semibold uppercase tracking-[0.14em] ${
            onNavy ? "text-[#8fcdf3]" : dark ? "text-[#8fcdf3]" : "text-[#4169e1]"
          }`}
        >
          {label}
        </span>
      </div>
    </div>
  );
}
