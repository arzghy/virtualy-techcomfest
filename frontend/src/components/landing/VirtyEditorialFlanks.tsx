// Catatan karakter dan pengatur ekspresi Virty di sisi kiri-kanan layar lebar tanpa duplikasi foto produk.
"use client";

import type { VirtyPose } from "./VirtyGreeting";

const MASCOT_SWATCHES = [
  { name: "Putih", hex: "#ffffff" },
  { name: "Royal Blue", hex: "#4169e1" },
  { name: "Sky Blue", hex: "#8fcdf3" },
] as const;

const EXPRESSION_CONTROLS: ReadonlyArray<{ label: string; pose: VirtyPose; tabIdx: number }> = [
  { label: "Senyum", pose: "smile", tabIdx: 0 },
  { label: "Semangat", pose: "excited", tabIdx: 1 },
  { label: "Ceria", pose: "laugh", tabIdx: 2 },
];

export function VirtyLeftFlank({
  dark,
  activeTab,
}: {
  dark: boolean;
  activeTab: number;
}) {
  return (
    <aside
      aria-label="Palet dan karakter Virty"
      className="hidden min-w-0 flex-col items-start justify-between gap-16 lg:col-span-3 lg:flex"
    >
      <div
        data-focused={activeTab === 1 ? "true" : "false"}
        className={`virty-flank-card border-l-2 pl-4 text-left ${
          dark ? "border-[#8fcdf3]/55" : "border-[#4169e1]/50"
        }`}
      >
        <p className={`text-[11px] font-semibold tabular-nums ${dark ? "text-[#8fcdf3]" : "text-[#4169e1]"}`}>
          01 · Palet Virty
        </p>

        <div className="mt-3 flex items-center gap-2.5" aria-label="Tiga warna utama Virty">
          {MASCOT_SWATCHES.map((swatch) => (
            <span
              key={swatch.name}
              title={swatch.name}
              className={`size-4 rounded-full border ${
                dark ? "border-white/25" : "border-[#1d3557]/20"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          ))}
        </div>

        <p className={`mt-3 max-w-[24ch] text-[12.5px] leading-[1.6] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
          Tubuh putih bersih dengan aksen biru khas Virtualy.
        </p>
      </div>

      <p
        data-focused={activeTab === 0 ? "true" : "false"}
        className={`virty-flank-card ml-4 max-w-[24ch] text-left text-[12px] leading-[1.65] ${
          dark ? "text-[#b8c9da]" : "text-[#485c73]"
        }`}
      >
        Lahir untuk membuat ruang belanja digital terasa akrab dan hangat.
      </p>
    </aside>
  );
}

export function VirtyRightFlank({
  dark,
  activeTab,
  onSelectPose,
  onGreet,
}: {
  dark: boolean;
  activeTab: number;
  onSelectPose: (tabIdx: number) => void;
  onGreet: () => void;
}) {
  return (
    <aside
      aria-label="Kendali ekspresi dan sapaan Virty"
      className="hidden min-w-0 flex-col items-end justify-between gap-16 lg:col-span-3 lg:flex"
    >
      <div
        data-focused="true"
        className={`virty-flank-card border-r-2 pr-4 text-right ${
          dark ? "border-[#8fcdf3]/55" : "border-[#4169e1]/50"
        }`}
      >
        <p className={`text-[11px] font-semibold ${dark ? "text-[#8fcdf3]" : "text-[#4169e1]"}`}>
          Ekspresi Virty
        </p>

        <div
          role="group"
          aria-label="Ubah ekspresi Virty"
          className="mt-2.5 flex flex-wrap justify-end gap-1.5"
        >
          {EXPRESSION_CONTROLS.map((item) => {
            const active = activeTab === item.tabIdx;
            return (
              <button
                key={item.pose}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectPose(item.tabIdx)}
                className={`min-h-[36px] rounded-full border px-3 text-[11.5px] font-semibold transition-colors duration-150 active:scale-[0.97] ${
                  active
                    ? "border-[#4169e1] bg-[#4169e1] text-white"
                    : dark
                      ? "border-white/15 bg-[#181c24]/80 text-[#b8c9da] hover:border-[#8fcdf3] hover:text-white"
                      : "border-[#1d3557]/15 bg-white/85 text-[#1d3557] hover:border-[#4169e1]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onGreet}
        className={`mr-4 inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 text-[12px] font-semibold transition-colors duration-150 active:scale-[0.97] ${
          dark
            ? "border-white/15 bg-[#181c24]/85 text-[#8fcdf3] hover:border-[#8fcdf3]"
            : "border-[#1d3557]/15 bg-white/85 text-[#1d3557] hover:border-[#4169e1]"
        }`}
      >
        <span aria-hidden="true" className="size-2 rounded-full bg-[#4169e1]" />
        <span>Sapa Virty</span>
      </button>
    </aside>
  );
}
