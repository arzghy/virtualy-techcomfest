"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MapPin, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { INDONESIA_REGIONS, type IndonesiaRegion } from "@/dashboard/indonesia-regions";

interface RegionComboboxProps {
  value: IndonesiaRegion | null;
  onChange: (region: IndonesiaRegion | null) => void;
  placeholder: string;
  ariaLabel: string;
  variant: "map" | "sheet";
  loading?: boolean;
  /** Jumlah toko terdaftar per ID kabupaten/kota (khusus filter di container Toko di peta). */
  storeCounts?: ReadonlyMap<string, number>;
  align?: "left" | "right";
  className?: string;
}

export function RegionCombobox({
  value,
  onChange,
  placeholder,
  ariaLabel,
  variant,
  loading = false,
  storeCounts,
  align = "left",
  className,
}: RegionComboboxProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    setSearch("");
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    const onPointerDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const trimmed = search.trim().toLocaleLowerCase("id-ID");

  const { registeredMatches, otherMatches } = useMemo(() => {
    const filtered = trimmed
      ? INDONESIA_REGIONS.filter((region) => region.searchText.includes(trimmed))
      : INDONESIA_REGIONS;

    if (!storeCounts || storeCounts.size === 0 || trimmed) {
      return { registeredMatches: [] as IndonesiaRegion[], otherMatches: filtered };
    }

    const withStores: IndonesiaRegion[] = [];
    const rest: IndonesiaRegion[] = [];
    for (const region of filtered) {
      if ((storeCounts.get(region.id) ?? 0) > 0) withStores.push(region);
      else rest.push(region);
    }
    return { registeredMatches: withStores, otherMatches: rest };
  }, [trimmed, storeCounts]);

  const selectRegion = (region: IndonesiaRegion | null) => {
    onChange(region);
    setOpen(false);
  };

  const renderRow = (region: IndonesiaRegion) => {
    const selected = value?.id === region.id;
    const count = storeCounts?.get(region.id) ?? 0;
    return (
      <li key={region.id}>
        <button
          type="button"
          role="option"
          aria-selected={selected}
          onClick={() => selectRegion(region)}
          className={cn(
            "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
            selected ? "bg-canvas-soft font-medium text-primary" : "text-ink hover:bg-canvas-soft",
          )}
        >
          <span className="min-w-0">
            <span className="block truncate font-medium">{region.name}</span>
            <span className="block truncate text-[11px] text-muted">{region.province}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {count > 0 ? (
              <span className="rounded-full bg-[rgba(65,105,225,0.12)] px-2 py-0.5 text-[10px] font-medium text-primary tabular-nums">
                {count} toko
              </span>
            ) : null}
            {selected ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : null}
          </span>
        </button>
      </li>
    );
  };

  const isMap = variant === "map";

  return (
    <div ref={wrapRef} className={cn("relative", className)}>
      <div
        className={cn(
          "flex w-full items-center transition-colors",
          isMap
            ? "h-9 rounded-full border border-line bg-surface shadow-[0_6px_22px_rgba(29,53,87,0.16)] focus-within:border-cornflower hover:border-cornflower sm:h-11"
            : "h-9 rounded-lg border border-white/25 bg-white/15 focus-within:border-white hover:bg-white/20",
        )}
      >
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "flex h-full min-w-0 flex-1 items-center text-left focus-visible:outline-none",
            isMap
              ? "gap-1.5 pl-2.5 pr-0.5 text-xs text-ink sm:gap-2 sm:pl-3.5 sm:pr-1.5 sm:text-sm"
              : "gap-2 pl-2.5 pr-1 text-xs text-white",
          )}
        >
          {loading ? (
            <Loader2
              className={cn("size-3.5 shrink-0 animate-spin sm:size-4", isMap ? "text-primary" : "text-white")}
              aria-hidden="true"
            />
          ) : (
            <MapPin
              className={cn("size-3.5 shrink-0 sm:size-4", isMap ? "text-primary" : "text-white/90")}
              strokeWidth={1.7}
              aria-hidden="true"
            />
          )}
          <span
            className={cn(
              isMap ? "min-w-0 flex-1 truncate sm:flex-none sm:whitespace-nowrap" : "min-w-0 flex-1 truncate",
              !value && (isMap ? "text-muted" : "text-white/85"),
            )}
          >
            {value ? value.name : placeholder}
          </span>
        </button>

        {value ? (
          <button
            type="button"
            aria-label="Hapus filter kota/kabupaten"
            onClick={() => selectRegion(null)}
            className={cn(
              "grid size-5 shrink-0 place-items-center rounded-full transition-colors sm:size-6",
              isMap ? "text-muted hover:bg-canvas-soft hover:text-ink" : "text-white/85 hover:bg-white/20 hover:text-white",
            )}
          >
            <X className="size-3 sm:size-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => setOpen((current) => !current)}
          className={cn(
            "grid h-full shrink-0 place-items-center",
            isMap ? "pl-0.5 pr-2 text-muted sm:pr-3" : "pl-0.5 pr-2 text-white/80",
          )}
        >
          <ChevronDown
            className={cn("size-3.5 transition-transform duration-150 sm:size-4", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
      </div>

      {open ? (
        <div
          className={cn(
            "account-menu absolute z-40 overflow-hidden rounded-2xl border border-line bg-surface text-ink shadow-[0_18px_44px_rgba(9,20,38,0.26)]",
            isMap
              ? "top-[calc(100%+8px)] w-[min(300px,calc(100vw-4.25rem))] sm:w-[min(320px,calc(100vw-2rem))]"
              : "inset-x-0 top-[calc(100%+8px)]",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
                strokeWidth={1.7}
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari dari 514 kab/kota..."
                aria-label="Cari kabupaten atau kota"
                className="w-full rounded-lg border border-line bg-canvas py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-muted focus:border-cornflower focus:outline-none"
              />
            </div>
          </div>

          <ul role="listbox" aria-label={ariaLabel} className="max-h-64 overflow-y-auto p-1.5">
            {value ? (
              <li className="mb-1 border-b border-line pb-1">
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => selectRegion(null)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-medium text-primary transition-colors hover:bg-canvas-soft"
                >
                  <span>Semua kota / kabupaten</span>
                </button>
              </li>
            ) : null}

            {registeredMatches.length > 0 ? (
              <>
                <li className="px-2.5 pb-1 pt-1 text-xs font-medium text-muted">
                  Terdaftar di sistem
                </li>
                {registeredMatches.map(renderRow)}
                <li className="mt-1 border-t border-line px-2.5 pb-1 pt-2 text-xs font-medium text-muted">
                  Seluruh Indonesia ({INDONESIA_REGIONS.length})
                </li>
              </>
            ) : null}

            {otherMatches.length > 0 ? (
              otherMatches.map(renderRow)
            ) : registeredMatches.length === 0 ? (
              <li className="px-3 py-5 text-center text-xs text-muted">
                Kabupaten/kota tidak ditemukan.
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
