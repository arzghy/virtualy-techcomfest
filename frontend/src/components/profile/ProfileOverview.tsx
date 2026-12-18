"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Box,
  CalendarDays,
  LogOut,
  MapPin,
  Palette,
  ReceiptText,
  ScanLine,
  Star,
  Store,
  UserRound,
} from "lucide-react";
import { SalesAnalytics } from "@/components/dashboard/SalesAnalytics";
import { MyOrders } from "@/components/payment/MyOrders";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { PROFILE_TOUR_KEY, buildProfileTourSteps } from "@/components/tour/account-tour-steps";
import { VirtyFlight } from "@/components/virty/VirtyAvatar";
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
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-3 text-center text-sm font-medium transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-2 focus-visible:outline-primary";

const primaryActionClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-3 text-center text-sm font-medium text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function StoreCard({ store }: { store: StoreRecord }) {
  const slug = storeSlug(store.name);
  return (
    <article className="rounded-2xl border border-line bg-surface p-4 shadow-[0_8px_24px_rgba(29,53,87,0.05)] sm:p-5">
      <div className="flex items-start gap-3.5">
        {store.image_url ? (
          // Foto toko dari storage pemilik.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={store.image_url} alt="" className="size-14 shrink-0 rounded-xl object-cover ring-1 ring-line" />
        ) : (
          <span
            className="grid size-14 shrink-0 place-items-center rounded-xl text-white ring-1 ring-black/5"
            style={{ backgroundColor: store.facade_color }}
            aria-hidden="true"
          >
            <Store className="size-5" strokeWidth={1.6} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-semibold leading-snug">{store.name}</h3>
          <p className="mt-1 flex items-start gap-1.5 text-sm leading-relaxed text-muted">
            <MapPin className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            <span className="line-clamp-2">{store.address}</span>
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-muted tabular-nums">
            <Star className="size-3.5 shrink-0 text-primary" strokeWidth={1.6} aria-hidden="true" />
            {formatRating(store)}
          </p>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Link href={`/simulation/${slug}`} className={`${primaryActionClass} col-span-2`}>
          <Box className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
          Kunjungi toko 3D
        </Link>
        <Link href={`/simulation/${slug}?desain=1`} className={actionClass}>
          <Palette className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
          Desain 3D
        </Link>
        <Link href="/dashboard/voucher" className={actionClass}>
          <ScanLine className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
          Tukar voucher
        </Link>
      </div>
    </article>
  );
}

/** Isi halaman profil: identitas, pesanan terbaru, toko milik pengguna, dan analitik penjualan. */
export function ProfileOverview({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const apiEnabled = isStoreApiEnabled();
  const [ownedStores, setOwnedStores] = useState<StoreRecord[] | null>(null);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [storeReload, setStoreReload] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setStoreError(null);
    loadStores()
      .then((all) => {
        if (active) setOwnedStores(all.filter((store) => store.owner_id === user.id));
      })
      .catch((reason: unknown) => {
        if (!active) return;
        // Gagal memuat bukan berarti "belum punya toko": tampilkan error terpisah.
        setOwnedStores([]);
        setStoreError(reason instanceof Error ? reason.message : "Daftar toko gagal dimuat.");
      });
    return () => {
      active = false;
    };
  }, [user.id, storeReload]);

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
  const role = ownedStores === null ? null : isOwner ? "Pemilik toko" : "Pembeli";
  const joined = joinedLabel(user.createdAt);
  const tourSteps = useMemo(() => buildProfileTourSteps(isOwner), [isOwner]);
  const tour = useSpotlightTour({
    storageKey: PROFILE_TOUR_KEY,
    steps: tourSteps,
    blocked: ownedStores === null && apiEnabled,
    syncDeps: [isOwner],
  });

  return (
    <div className="space-y-8 sm:space-y-10">
      <section
        data-tour="profile-hero"
        className="relative overflow-hidden rounded-2xl bg-primary text-white shadow-[0_16px_40px_rgba(65,105,225,0.18)]"
        aria-labelledby="profile-name"
      >
        <VirtyFlight showMascot={false} className="virty-flight--profile-background" />
        <div className="relative z-10 p-5 sm:p-6 lg:p-8">
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 flex-col gap-5 sm:flex-row sm:items-center">
              {user.avatarUrl && !avatarFailed ? (
                // Foto profil dari akun Google.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="size-20 shrink-0 rounded-full object-cover ring-4 ring-white/20 sm:size-24"
                />
              ) : (
                <span
                  className="grid size-20 shrink-0 place-items-center rounded-full bg-white font-display text-2xl font-semibold text-primary ring-4 ring-white/20 sm:size-24 sm:text-3xl"
                  aria-hidden="true"
                >
                  {initialsOf(user.name) || "V"}
                </span>
              )}

              <div className="min-w-0">
                <h1 id="profile-name" className="break-words text-2xl font-semibold leading-tight tracking-[-0.03em] sm:text-3xl">
                  {user.name}
                </h1>
                <p className="mt-1.5 break-words text-sm text-white/75">{user.email ?? "Email tidak tersedia"}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium">
                  {role ? (
                    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5">
                      <UserRound className="size-3.5" strokeWidth={1.7} aria-hidden="true" />
                      {role}
                    </span>
                  ) : null}
                  {joined ? (
                    <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5">
                      <CalendarDays className="size-3.5" strokeWidth={1.7} aria-hidden="true" />
                      {joined}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4 border-t border-white/20 pt-5 sm:flex-row sm:items-center sm:justify-between md:w-48 md:shrink-0 md:flex-col md:items-stretch md:border-l md:border-t-0 md:pl-6 md:pt-0">
              <div>
                <p className="text-sm text-white/70">Toko terdaftar</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums">
                  {ownedStores === null ? "-" : ownedStores.length.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="flex flex-col items-stretch gap-2 sm:items-end md:mt-5 md:items-stretch">
                <button
                  type="button"
                  onClick={() => void signOut()}
                  disabled={signingOut}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-primary transition-colors hover:bg-ice disabled:opacity-50"
                >
                  <LogOut className="size-4 shrink-0" strokeWidth={1.7} aria-hidden="true" />
                  {signingOut ? "Keluar…" : "Keluar Akun"}
                </button>
                {signOutError ? (
                  <p role="alert" className="max-w-48 text-right text-xs text-white md:text-left">
                    {signOutError}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-8">
        <section data-tour="profile-orders" className="min-w-0" aria-labelledby="profile-orders">
          <div className="flex min-h-10 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-canvas text-primary" aria-hidden="true">
                <ReceiptText className="size-5" strokeWidth={1.6} />
              </span>
              <div>
                <h2 id="profile-orders" className="text-base font-semibold sm:text-lg">
                  Pesanan & voucher
                </h2>
                <p className="text-xs text-muted sm:text-sm">Transaksi terbaru Anda.</p>
              </div>
            </div>
            <Link
              href="/pesanan"
              className="ml-[52px] inline-flex min-h-10 shrink-0 items-center self-start gap-1.5 rounded-lg px-2 text-sm font-medium text-primary transition-colors hover:bg-canvas hover:text-primary-hover sm:ml-0 sm:self-auto"
            >
              Lihat semua
              <ArrowRight className="size-3.5" strokeWidth={1.7} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-4">
            <MyOrders limit={3} />
          </div>
        </section>

        <section data-tour="profile-store" className="min-w-0" aria-labelledby="profile-store" aria-busy={ownedStores === null && apiEnabled}>
          <div className="flex min-h-10 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-canvas text-primary" aria-hidden="true">
              <Store className="size-5" strokeWidth={1.6} />
            </span>
            <div>
              <h2 id="profile-store" className="text-base font-semibold sm:text-lg">
                Toko saya
              </h2>
              <p className="text-xs text-muted sm:text-sm">Kelola toko dan etalase 3D Anda.</p>
            </div>
          </div>

          {ownedStores === null && apiEnabled ? (
            <div className="mt-4 h-72 animate-pulse rounded-2xl border border-line bg-surface motion-reduce:animate-none" role="status">
              <span className="sr-only">Memuat toko…</span>
            </div>
          ) : storeError ? (
            <div className="mt-4 rounded-2xl border border-danger bg-surface p-5 sm:p-6" role="alert">
              <h3 className="font-semibold text-danger">Daftar toko gagal dimuat</h3>
              <p className="mt-1.5 break-words text-sm leading-relaxed text-muted">{storeError}</p>
              <button
                type="button"
                onClick={() => {
                  setOwnedStores(null);
                  setStoreReload((value) => value + 1);
                }}
                className={`${actionClass} mt-5 w-full sm:w-auto`}
              >
                Coba lagi
              </button>
            </div>
          ) : isOwner && ownedStores ? (
            <div className="mt-4 space-y-4">
              {ownedStores.map((store) => (
                <StoreCard key={store.id} store={store} />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-cornflower/60 bg-canvas p-5 sm:p-6">
              <span className="grid size-11 place-items-center rounded-xl bg-panel text-primary" aria-hidden="true">
                <Store className="size-5" strokeWidth={1.6} />
              </span>
              <h3 className="mt-4 font-semibold">Belum punya toko</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                Pasang pin lokasi usahamu di peta, lalu isi rak toko 3D dengan produk dari foto.
              </p>
              <Link href="/dashboard" className={`${primaryActionClass} mt-5 w-full sm:w-auto`}>
                <Store className="size-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                Buat toko di peta
              </Link>
            </div>
          )}
        </section>
      </div>

      {isOwner && ownedStores ? (
        <div data-tour="profile-analytics" className="border-t border-line pt-8 sm:pt-10">
          <SalesAnalytics stores={ownedStores} />
        </div>
      ) : null}

      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={tourSteps.length}
        direction={tour.direction}
        instant={tour.instant}
        targetBox={tour.targetBox}
        viewport={tour.viewport}
        onNext={() => tour.next(false)}
        onPrev={() => tour.prev(false)}
        onGoTo={tour.goTo}
        onSkip={tour.skip}
      />
    </div>
  );
}
