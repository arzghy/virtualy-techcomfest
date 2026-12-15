/** Jendela contoh percakapan interaktif dengan Virty AI dengan transisi spring Emil dan foto WebP. */
"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { useState, type FormEvent } from "react";
import { VirtyAvatar } from "@/components/virty/VirtyAvatar";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { VIRTY_CHAT_PRESETS } from "./virty-demo-reply";

export default function VirtyConversationCard({ dark }: { dark: boolean }) {
  const [presetIndex, setPresetIndex] = useState(0);
  const [customQuery, setCustomQuery] = useState("");
  const reducedMotion = useReducedMotion();
  const activePreset = VIRTY_CHAT_PRESETS[presetIndex];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const q = customQuery.trim().toLowerCase();
    if (q.includes("kemeja") || q.includes("cihapit")) setPresetIndex(1);
    else if (q.includes("rok") || q.includes("sora") || q.includes("dago")) setPresetIndex(2);
    else if (q.includes("jaket") || q.includes("denim")) setPresetIndex(0);
    else setPresetIndex((prev) => (prev + 1) % VIRTY_CHAT_PRESETS.length);
    setCustomQuery("");
  };

  const swapTransition = reducedMotion
    ? { duration: 0.01 }
    : { duration: 0.2, ease: [0.23, 1, 0.32, 1] as const };

  return (
    <div
      className={`vy-frame-shadow vy-frame-shadow--deep overflow-hidden rounded-[22px] border sm:rounded-[24px] ${
        dark ? "border-white/10 bg-[#14171f] text-white" : "border-[#d7e6ec] bg-white text-[#1d3557]"
      }`}
    >
      <div
        className={`flex items-center justify-between gap-3 border-b px-4 py-4 sm:px-6 sm:py-5 ${
          dark ? "border-white/10" : "border-[#e6eef3]"
        }`}
      >
        <div className="flex items-center gap-3.5">
          <div
            className={`grid size-11 shrink-0 place-items-center rounded-full border sm:size-12 ${
              dark ? "border-white/15 bg-[#1e2430]" : "border-[#d7e6ec] bg-[#8fcdf3]/20"
            }`}
          >
            <VirtyAvatar className="size-8 sm:size-9" />
          </div>
          <div>
            <p className="text-[14px] font-semibold leading-[1.3] sm:text-[15px]">Virty</p>
            <p className={`text-[10.5px] sm:text-[11px] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
              Pemandu toko Virtualy
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className="size-2 rounded-full bg-[#4169e1] ring-[3px] ring-[#8fcdf3]/45"
          />
          <span className={`text-[10.5px] font-semibold sm:text-[11px] ${dark ? "text-[#8fcdf3]" : "text-[#1d3557]"}`}>
            Siap membantu
          </span>
        </div>
      </div>

      <div className="grid gap-4 p-4 sm:gap-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <p
            className={`text-[10px] font-semibold uppercase tracking-[0.06em] ${
              dark ? "text-[#8fcdf3]" : "text-[#3257d0]"
            }`}
          >
            Contoh percakapan
          </p>

          <div
            className={`flex w-full flex-wrap justify-between gap-1 rounded-full border p-1 sm:w-auto sm:justify-start ${
              dark ? "border-white/10 bg-[#181c24]" : "border-[#dce7ed] bg-[#f4f8fb]"
            }`}
            role="group"
            aria-label="Pilih contoh pertanyaan Virty"
          >
            {VIRTY_CHAT_PRESETS.map((preset, idx) => {
              const active = idx === presetIndex;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setPresetIndex(idx)}
                  aria-pressed={active}
                  className={`relative min-h-[34px] flex-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold transition-colors duration-150 active:scale-[0.97] sm:min-h-[30px] sm:flex-none sm:px-3 ${
                    active
                      ? "text-white"
                      : dark
                        ? "text-[#b8c9da] hover:text-white"
                        : "text-[#485c73] hover:text-[#1d3557]"
                  }`}
                >
                  {active &&
                    (reducedMotion ? (
                      <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[#4169e1]" />
                    ) : (
                      <motion.span
                        layoutId="virty-preset-pill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-full bg-[#4169e1] shadow-sm"
                      />
                    ))}
                  <span className="relative z-10">{preset.chip}</span>
                </button>
              );
            })}
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activePreset.id}
            initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: -4, scale: 0.99 }}
            transition={swapTransition}
            className="grid gap-3.5"
          >
            <div className="flex justify-end">
              <p className="max-w-[86%] rounded-[18px] rounded-br-[6px] bg-[#4169e1] px-4 py-3 text-[12px] font-medium leading-[1.55] text-white shadow-sm sm:max-w-[374px] sm:px-5 sm:py-3.5 sm:text-[13px]">
                {activePreset.userPrompt}
              </p>
            </div>

            <div
              aria-live="polite"
              className={`rounded-[18px] rounded-bl-[6px] border p-4 sm:max-w-[520px] sm:p-5 ${
                dark ? "border-white/10 bg-[#181c24]" : "border-[#e3ded4] bg-[#faf8f4]"
              }`}
            >
              <p className="text-[11.5px] font-semibold sm:text-[12px]">{activePreset.assistantIntro}</p>

              <div className="mt-3.5 flex items-stretch gap-3 sm:gap-4">
                <div
                  className={`relative h-[108px] w-[84px] shrink-0 overflow-hidden rounded-[12px] border sm:h-[132px] sm:w-[104px] ${
                    dark ? "border-white/10 bg-[#0d1016]" : "border-[#e3ded4] bg-white"
                  }`}
                >
                  <Image
                    src={activePreset.imageSrc}
                    alt={activePreset.productTitle}
                    width={240}
                    height={300}
                    sizes="104px"
                    className="size-full object-cover"
                  />
                </div>

                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <div>
                    <p className="text-[13px] font-semibold leading-[1.35] sm:text-[14.5px]">
                      {activePreset.productTitle}
                    </p>
                    <p className={`mt-1 text-[11px] sm:text-[11.5px] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
                      {activePreset.storeMeta}
                    </p>
                    <p className={`mt-2 text-[11px] font-semibold ${dark ? "text-[#8fcdf3]" : "text-[#284fc7]"}`}>
                      {activePreset.stockNote}
                    </p>
                  </div>

                  <a
                    href="#teleport-toko"
                    className={`mt-3 inline-flex h-[36px] w-fit items-center gap-1.5 rounded-full border px-4 text-[12px] font-semibold transition-colors duration-150 active:scale-[0.97] ${
                      dark
                        ? "border-white/15 bg-[#222733] text-[#8fcdf3] hover:border-[#8fcdf3]"
                        : "border-[#d7e6ec] bg-white text-[#1d3557] hover:border-[#4169e1] hover:text-[#4169e1]"
                    }`}
                  >
                    <span>Lihat koleksi</span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </motion.div>
        </AnimatePresence>

        <div
          className={`flex flex-col gap-3 rounded-[14px] border p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-4 ${
            dark ? "border-white/10 bg-[#181c24]" : "border-[#e3ded4] bg-white"
          }`}
        >
          <span
            className={`inline-flex h-7 w-fit shrink-0 items-center rounded-full px-3.5 text-[10.5px] font-semibold ${
              dark ? "bg-[#222733] text-[#8fcdf3]" : "bg-[#8fcdf3]/35 text-[#1d3557]"
            }`}
          >
            Pemilik toko
          </span>
          <div className="min-w-0">
            <p className="text-[11.5px] font-medium leading-[1.45] sm:text-[12.5px]">
              “Perbarui stok jaket denim jadi 6.”
            </p>
            <p className={`mt-0.5 text-[10.5px] sm:text-[11px] ${dark ? "text-[#b8c9da]" : "text-[#485c73]"}`}>
              Virty siap membantu setelah kamu masuk.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className={`flex min-h-[46px] items-center gap-2 rounded-full border pl-4 pr-1.5 transition-colors duration-150 focus-within:border-[#4169e1] ${
            dark ? "border-white/10 bg-[#181c24]" : "border-[#dce7ed] bg-[#f4f8fb]"
          }`}
        >
          <label htmlFor="virty-demo-input" className="sr-only">
            Coba kirim pertanyaan contoh ke Virty
          </label>
          <input
            id="virty-demo-input"
            type="text"
            value={customQuery}
            onChange={(event) => setCustomQuery(event.target.value)}
            placeholder="Tulis atau bicara dengan Virty…"
            className={`h-10 min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-[#61758e] ${
              dark ? "text-white placeholder:text-[#9cb0c4]" : "text-[#1d3557]"
            }`}
          />
          <button
            type="submit"
            aria-label="Kirim contoh pertanyaan ke Virty"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-[#4169e1] text-white transition-transform duration-150 hover:bg-[#3558c7] active:scale-[0.95]"
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
