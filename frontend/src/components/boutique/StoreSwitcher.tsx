"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Search } from "lucide-react";
import { storeCitySortKey } from "@/dashboard/indonesia-regions";
import { formatRating, loadStores, storeSlug, type StoreRecord } from "@/dashboard/stores";

interface StoreSwitcherProps {
  storeId: string;
  storeName: string;
  ratingLabel: string;
}

/** Kab/kota dari alamat (tahan kode pos & "Indonesia" di akhir alamat hasil geocoder). */
const cityOf = storeCitySortKey;

/** Nama toko di header toko 3D yang sekaligus menjadi pemilih toko lain. */
export function StoreSwitcher({ storeId, storeName, ratingLabel }: StoreSwitcherProps) {
  const router = useRouter();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [stores, setStores] = useState<StoreRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery("");
    window.setTimeout(() => searchRef.current?.focus(), 0);
    if (stores) return;
    let active = true;
    loadStores()
      .then((list) => {
        if (active) setStores([...list].sort((a, b) => a.name.localeCompare(b.name, "id-ID")));
      })
      .catch(() => {
        if (active) setError("Daftar toko belum dapat dimuat");
      });
    return () => {
      active = false;
    };
  }, [open, stores]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!stores) return [];
    if (!needle) return stores;
    return stores.filter(
      (store) => store.name.toLowerCase().includes(needle) || store.address.toLowerCase().includes(needle),
    );
  }, [stores, query]);

  const go = (store: StoreRecord) => {
    setOpen(false);
    if (store.id === storeId) return;
    if (typeof document !== "undefined" && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    router.push(`/simulation/${storeSlug(store.name)}`);
  };

  return (
    <div ref={rootRef} className="store-switcher">
      <button
        type="button"
        className="boutique-storefront store-switcher__trigger"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${storeName}, pindah ke toko lain`}
      >
        <span className="store-switcher__label">
          <strong>{storeName}</strong>
          <small>{ratingLabel}</small>
        </span>
        <ChevronDown className="store-switcher__chevron" aria-hidden="true" />
      </button>

      {open ? (
        <div className="store-switcher__panel">
          <label className="store-switcher__search">
            <Search aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari toko atau kota"
              aria-label="Cari toko atau kota"
            />
          </label>
          {error ? <p className="store-switcher__note">{error}</p> : null}
          {!error && !stores ? <p className="store-switcher__note">Memuat toko</p> : null}
          {stores && filtered.length === 0 ? <p className="store-switcher__note">Toko tidak ditemukan</p> : null}
          {filtered.length > 0 ? (
            <ul id={listId} role="listbox" aria-label="Pilih toko" className="store-switcher__list">
              {filtered.map((store) => {
                const current = store.id === storeId;
                return (
                  <li key={store.id} role="option" aria-selected={current}>
                    <button type="button" onClick={() => go(store)} className="store-switcher__option">
                      <span className="store-switcher__swatch" style={{ background: store.facade_color }} aria-hidden="true" />
                      <span className="store-switcher__text">
                        <span>{store.name}</span>
                        <small>
                          {cityOf(store.address)} · {formatRating(store)}
                        </small>
                      </span>
                      {current ? <Check className="store-switcher__check" aria-label="Toko saat ini" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
