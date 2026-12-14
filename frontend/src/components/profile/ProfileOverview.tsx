"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Box, LogOut, MapPin, Palette, ScanLine, Store } from "lucide-react";
import { SalesAnalytics } from "@/components/dashboard/SalesAnalytics";
import { MyOrders } from "@/components/payment/MyOrders";
import { formatRating, isStoreApiEnabled, loadStores, storeSlug, type StoreRecord } from "@/dashboard/stores";
import { createClient } from "@/lib/supabase/client";

export interface ProfileUser {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  createdAt: string | null;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function joinedLabel(createdAt: string | null): string | null {
  if (!createdAt) return null;
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return `Bergabung ${date.toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" })}`;
}

const actionClass =
  "inline-flex min-h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm transition-colors hover:border-primary/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-primary";

function StoreCard({ store }: { store: StoreRecord }) {
  const slug = storeSlug(store.name);
  return (
    <div className="rounded-xl border border-line bg-surface p-5">
      <div className="flex items-start gap-4">
        {store.image_url ? (
          // Foto toko dari storage pemilik.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.image_url} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
        ) : (
          <span
            className="grid size-14 shrink-0 place-items-center rounded-lg text-white"
            style={{ backgroundColor: store.facade_color }}
            aria-hidden="true"
          >
            <Store className="size-5" strokeWidth={1.6} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{store.name}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-sm text-muted">
            <MapPin className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <span className="line-clamp-2">{store.address}</span>
          </p>
          <p className="mt-1 text-xs text-muted tabular-nums">{formatRating(store)}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`/simulation/${slug}`} className={actionClass}>
          <Box className="size-4" strokeWidth={1.6} aria-hidden="true" />
          Kunjungi toko 3D
        </Link>
        <Link href={`/simulation/${slug}?desain=1`} className={actionClass}>
          <Palette className="size-4" strokeWidth={1.6} aria-hidden="true" />
          Desain 3D
        </Link>
        <Link href="/dashboard/voucher" className={actionClass}>
          <ScanLine className="size-4" strokeWidth={1.6} aria-hidden="true" />
          Tukar voucher
        </Link>
      </div>
    </div>
  );
}

/** Isi halaman profil: identitas, pesanan terbaru, toko milik pengguna, dan analitik penjualan. */
export function ProfileOverview({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const apiEnabled = isStoreApiEnabled();
  const [ownedStores, setOwnedStores] = useState<StoreRecord[] | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let active = true;
    loadStores()
      .then((all) => {
        if (active) setOwnedStores(all.filter((store) => store.owner_id === user.id));
      })
      .catch(() => {
        if (active) setOwnedStores([]);
      });
    return () => {
      active = false;
    };
  }, [user.id]);

  const signOut = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      const { error } = await createClient().auth.signOut();
      if (error) throw error;
      router.replace("/login");
      router.refresh();
    } catch {
      setSigningOut(false);
      setSignOutError("Sesi belum dapat ditutup. Coba lagi");
    }
  };

  const isOwner = (ownedStores?.length ?? 0) > 0;
  const role = ownedStores === null ? null : isOwner ? `Pemilik ${ownedStores[0].name}` : "Pembeli";
  const joined = joinedLabel(user.createdAt);

  return (
    <div className="space-y-10">
      <section className="flex flex-wrap items-center gap-5" aria-labelledby="profile-name">
        {user.avatarUrl && !avatarFailed ? (
          // Foto profil dari akun Google.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={user.avatarUrl}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="size-16 shrink-0 rounded-full object-cover ring-1 ring-line"
          />
        ) : (
          <span
            className="grid size-16 shrink-0 place-items-center rounded-full bg-canvas-soft text-lg font-semibold ring-1 ring-line"
            aria-hidden="true"
          >
            {initialsOf(user.name) || "V"}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 id="profile-name" className="truncate text-2xl font-semibold tracking-[-0.01em]">
            {user.name}
          </h1>
          <p className="truncate text-sm text-muted">{user.email ?? "Email tidak tersedia"}</p>
          <p className="mt-1 min-h-5 text-sm text-muted">
            {[role, joined].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex basis-full flex-col items-start gap-1 sm:basis-auto sm:items-end">
          <button
            type="button"
            onClick={() => void signOut()}
            disabled={signingOut}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line px-3 text-sm text-danger transition-colors hover:border-danger/50 disabled:opacity-50"
          >
            <LogOut className="size-4" strokeWidth={1.6} aria-hidden="true" />
            {signingOut ? "Keluar" : "Keluar dari akun"}
          </button>
          {signOutError ? (
            <p role="alert" className="text-xs text-danger">
              {signOutError}
            </p>
          ) : null}
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section className="space-y-3" aria-labelledby="profile-orders">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="profile-orders" className="text-lg font-semibold">
              Pesanan & voucher
            </h2>
            <Link href="/pesanan" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Lihat semua
              <ArrowRight className="size-3.5" strokeWidth={1.6} aria-hidden="true" />
            </Link>
          </div>
          <MyOrders limit={3} />
        </section>

        <section className="space-y-3" aria-labelledby="profile-store">
          <h2 id="profile-store" className="text-lg font-semibold">
            Toko saya
          </h2>
          {ownedStores === null && apiEnabled ? (
            <div className="h-36 animate-pulse rounded-xl border border-line bg-surface motion-reduce:animate-none" />
          ) : isOwner && ownedStores ? (
            <div className="space-y-3">
              {ownedStores.map((store) => (
                <StoreCard key={store.id} store={store} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-line bg-surface p-5">
              <p className="font-medium">Belum punya toko</p>
              <p className="mt-1 text-sm text-muted">
                Pasang pin lokasi usahamu di peta, lalu isi rak toko 3D dengan produk dari foto.
              </p>
              <Link href="/dashboard" className={`${actionClass} mt-4`}>
                <Store className="size-4" strokeWidth={1.6} aria-hidden="true" />
                Buka toko di peta
              </Link>
            </div>
          )}
        </section>
      </div>

      {isOwner && ownedStores ? <SalesAnalytics stores={ownedStores} /> : null}
    </div>
  );
}
