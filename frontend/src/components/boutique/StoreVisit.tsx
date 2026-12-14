"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { formatRating, getStoreBySlug, type StoreRecord } from "@/dashboard/stores";
import { BoutiqueExperience } from "./BoutiqueExperience";

type VisitState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; store: StoreRecord; userId: string | null };

/** Membuka butik 3D milik satu toko dari peta: produk toko itu saja, atau rak kosong. */
export function StoreVisit({ slug, manage, design = false }: { slug: string; manage: boolean; design?: boolean }) {
  const [state, setState] = useState<VisitState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    // Pindah toko lewat pemilih toko: lepas butik lama dulu agar scene 3D dibuat ulang bersih.
    setState({ status: "loading" });
    const resolveUser = async (): Promise<string | null> => {
      if (!hasSupabaseConfig()) return null;
      try {
        const { data } = await createClient().auth.getUser();
        return data.user?.id ?? null;
      } catch {
        return null;
      }
    };
    const resolveStore = async (): Promise<StoreRecord | null> => {
      try {
        return await getStoreBySlug(slug);
      } catch {
        return null;
      }
    };
    void Promise.all([resolveStore(), resolveUser()]).then(([store, userId]) => {
      if (!active) return;
      setState(store ? { status: "ready", store, userId } : { status: "missing" });
    });
    return () => {
      active = false;
    };
  }, [slug]);

  if (state.status === "loading") {
    return <div className="boutique-arrival" style={{ animation: "none" }} aria-hidden="true" />;
  }

  if (state.status === "missing") {
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas p-8 text-center">
        <div className="max-w-sm space-y-4">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">Toko tidak ditemukan</h1>
          <p className="text-sm text-muted">Toko ini mungkin dibuat di browser lain. Kembali ke peta untuk memilih toko.</p>
          <Link href="/dashboard" className="inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white">
            Kembali ke peta
          </Link>
        </div>
      </main>
    );
  }

  const { store, userId } = state;
  const isOwner = userId !== null && userId === store.owner_id;

  return (
    <>
      <BoutiqueExperience
        key={store.id}
        store={{ id: store.id, name: store.name, ratingLabel: formatRating(store), isOwner, theme: store.theme ?? null }}
        openStudioOnReady={manage && isOwner}
        openDesignerOnReady={design && isOwner}
      />
      <div className="boutique-arrival" aria-hidden="true">
        <p>{store.name}</p>
      </div>
    </>
  );
}
