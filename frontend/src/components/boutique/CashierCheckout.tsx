"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, Clock3, HelpCircle, LogIn, QrCode, ShoppingBag, Star, Store, X } from "lucide-react";
import { SandboxPaymentHint } from "@/components/payment/SandboxPaymentHint";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { CASHIER_TOUR_KEY, CASHIER_TOUR_STEPS } from "@/components/tour/panel-tour-steps";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { setPendingMapFocus } from "@/dashboard/stores";
import { finalPrice, formatRupiah, type BoutiqueProduct } from "@/store3d/catalog";
import {
  checkoutCart,
  openSnap,
  syncOrderStatus,
  type CheckoutContact,
  type Order,
  type SnapResult,
} from "@/payment/orders";

export interface CheckoutLine {
  key: string;
  product: BoutiqueProduct;
  size?: string;
  quantity: number;
}

interface CashierCheckoutProps {
  open: boolean;
  storeId?: string;
  storeName: string;
  lines: readonly CheckoutLine[];
  /** Alasan pembayaran tidak bisa dilakukan (simulasi, toko sendiri, Midtrans mati). */
  blockedReason: string | null;
  /** Tamu belum masuk: tombol bayar diganti tautan ke halaman masuk. */
  loginHref?: string | null;
  onClose: () => void;
  /** Snap selesai dengan sukses/pending: keranjang boleh dikosongkan. */
  onOrderPlaced: (order: Order, result: SnapResult) => void;
  /** Status pesanan sudah lunas di server. */
  onPaid: (order: Order) => void;
}

const CONTACT_KEY = "virtualy:checkout-contact:v1";
const POLL_INTERVAL_MS = 4000;
const POLL_LIMIT = 45;

function loadContact(): CheckoutContact {
  if (typeof window === "undefined") return { recipientName: "", phone: "", note: "" };
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CONTACT_KEY) ?? "null") as Partial<CheckoutContact> | null;
    return {
      recipientName: typeof parsed?.recipientName === "string" ? parsed.recipientName : "",
      phone: typeof parsed?.phone === "string" ? parsed.phone : "",
      note: "",
    };
  } catch {
    return { recipientName: "", phone: "", note: "" };
  }
}

function saveContact(contact: CheckoutContact): void {
  try {
    window.localStorage.setItem(
      CONTACT_KEY,
      JSON.stringify({ recipientName: contact.recipientName.trim(), phone: contact.phone.trim() }),
    );
  } catch {
    // Penyimpanan penuh/diblokir: form tetap bisa diisi manual.
  }
}

/** Sama dengan normalizePhone di backend: hasil 62xxxxxxxxxx. */
function normalizePhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!/^\+?[0-9 ().-]+$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  if (!/^628[0-9]{7,12}$/.test(digits)) return null;
  return digits;
}

function validate(contact: CheckoutContact): Partial<Record<keyof CheckoutContact, string>> {
  const errors: Partial<Record<keyof CheckoutContact, string>> = {};
  const name = contact.recipientName.trim().replace(/\s+/g, " ");
  if (name.length < 2) errors.recipientName = "Nama penerima minimal 2 huruf.";
  else if (name.length > 80) errors.recipientName = "Nama penerima maksimal 80 karakter.";
  if (!normalizePhone(contact.phone)) errors.phone = "Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.";
  if ((contact.note ?? "").trim().length > 280) errors.note = "Catatan maksimal 280 karakter.";
  return errors;
}

function linesSignature(lines: readonly CheckoutLine[]): string {
  return lines.map((line) => `${line.key}x${line.quantity}`).join(",");
}

export function CashierCheckout({
  open,
  storeId,
  storeName,
  lines,
  blockedReason,
  loginHref = null,
  onClose,
  onOrderPlaced,
  onPaid,
}: CashierCheckoutProps) {
  const formId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [contact, setContact] = useState<CheckoutContact>(loadContact);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof CheckoutContact, string>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Order | null>(null);
  // Pesanan yang Snap-nya ditutup sebelum selesai; dipakai lagi agar tidak dobel.
  const unfinished = useRef<{ order: Order; signature: string } | null>(null);
  const paidReported = useRef<string | null>(null);

  const tour = useSpotlightTour({
    storageKey: CASHIER_TOUR_KEY,
    steps: CASHIER_TOUR_STEPS,
    activeAllowed: open && !receipt && lines.length > 0,
    autoStart: true,
    autoStartDelayMs: 360,
    blocked: busy,
    syncDeps: [open, Boolean(receipt), lines.length],
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setFieldErrors({});
    if (!receipt) window.setTimeout(() => nameRef.current?.focus(), 50);
  }, [open, receipt]);

  const close = useCallback(() => {
    if (busy) return;
    setReceipt(null);
    onClose();
  }, [busy, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !tour.open) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, tour.open]);

  // Struk menunggu webhook Midtrans: tanya status berkala sampai lunas.
  useEffect(() => {
    if (!receipt || receipt.status !== "pending") return;
    let attempts = 0;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      attempts += 1;
      if (attempts > POLL_LIMIT) {
        window.clearInterval(timer);
        return;
      }
      try {
        const fresh = await syncOrderStatus(receipt.code);
        if (cancelled) return;
        if (fresh.status !== "pending") {
          window.clearInterval(timer);
          setReceipt(fresh);
        }
      } catch {
        // Jaringan putus sesaat; coba lagi di interval berikutnya.
      }
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [receipt]);

  useEffect(() => {
    if (receipt?.status === "paid" && paidReported.current !== receipt.code) {
      paidReported.current = receipt.code;
      onPaid(receipt);
    }
  }, [receipt, onPaid]);

  const subtotal = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + finalPrice(line.product) * line.quantity, 0);
  const saved = subtotal - total;

  const pay = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || blockedReason || loginHref || !storeId || lines.length === 0) return;
    const errors = validate(contact);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setBusy(true);
    setError(null);
    saveContact(contact);
    try {
      const signature = linesSignature(lines);
      let order = unfinished.current?.signature === signature ? unfinished.current.order : null;
      if (!order) {
        order = await checkoutCart(
          storeId,
          lines.map((line) => ({
            productId: line.product.id,
            quantity: line.quantity,
            color: line.product.colorName,
            size: line.size,
          })),
          {
            recipientName: contact.recipientName.trim().replace(/\s+/g, " "),
            phone: contact.phone,
            note: contact.note?.trim(),
          },
        );
      }
      if (!order.snap_token) throw new Error("Token pembayaran tidak diterima dari server.");
      const result = await openSnap(order.snap_token);
      if (result === "closed" || result === "error") {
        unfinished.current = { order, signature };
        setError(
          result === "closed"
            ? `Pembayaran belum selesai. Pesanan ${order.code} tersimpan; tekan Bayar lagi untuk melanjutkan.`
            : "Pembayaran ditolak. Coba metode lain.",
        );
        return;
      }
      unfinished.current = null;
      onOrderPlaced(order, result);
      let latest = order;
      try {
        latest = await syncOrderStatus(order.code);
      } catch {
        // Struk tetap tampil; status diperbarui lewat polling.
      }
      setReceipt(latest);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${formId}-title`}
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-line bg-surface text-ink shadow-xl sm:rounded-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <p className="text-xs font-medium text-muted">{storeName} · Kasir</p>
            <h2 id={`${formId}-title`} className="text-lg font-semibold">
              {receipt ? "Struk belanja" : "Checkout di kasir"}
            </h2>
          </div>
          <div className="flex items-center gap-1">
            {!receipt && lines.length > 0 ? (
              <button
                type="button"
                onClick={tour.restart}
                disabled={busy}
                className="rounded-lg p-2 text-muted hover:bg-canvas-soft hover:text-ink disabled:opacity-50"
                aria-label="Panduan kasir"
                title="Panduan kasir"
              >
                <HelpCircle className="size-5" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={close}
              disabled={busy}
              className="rounded-lg p-2 text-muted hover:bg-canvas-soft disabled:opacity-50"
              aria-label="Tutup kasir"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {receipt ? (
          <Receipt order={receipt} storeId={storeId} onDone={close} />
        ) : (
          <form id={formId} onSubmit={(event) => void pay(event)} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <div data-tour="cashier-summary" className="space-y-5">
                <ul className="divide-y divide-line rounded-xl border border-line">
                {lines.map((line) => {
                  const unitFinal = finalPrice(line.product);
                  const discounted = unitFinal < line.product.price;
                  return (
                    <li key={line.key} className="flex items-start justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{line.product.name}</p>
                        <p className="text-xs text-muted">
                          {[line.product.colorName, line.size ? `Ukuran ${line.size}` : null, `×${line.quantity}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {discounted ? (
                          <p className="mt-1 text-xs text-muted">
                            <s>{formatRupiah(line.product.price)}</s>{" "}
                            <span className="font-medium text-primary">-{line.product.discountPercent}%</span>{" "}
                            → {formatRupiah(unitFinal)} / pcs
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-muted">{formatRupiah(unitFinal)} / pcs</p>
                        )}
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">{formatRupiah(unitFinal * line.quantity)}</p>
                    </li>
                  );
                })}
              </ul>

              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted">Harga normal</dt>
                  <dd className="tabular-nums">{formatRupiah(subtotal)}</dd>
                </div>
                {saved > 0 ? (
                  <div className="flex justify-between">
                    <dt className="text-muted">Hemat diskon</dt>
                    <dd className="font-medium tabular-nums text-primary">-{formatRupiah(saved)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-line pt-2 text-base">
                  <dt className="font-semibold">Total bayar</dt>
                  <dd className="font-semibold tabular-nums">{formatRupiah(total)}</dd>
                </div>
              </dl>
              </div>

              <fieldset data-tour="cashier-contact" className="space-y-3">
                <legend className="mb-1 flex items-center gap-2 text-sm font-semibold">
                  <Store className="size-4" aria-hidden="true" /> Ambil di toko
                </legend>
                <p className="text-xs text-muted">
                  Tunjukkan voucher QR di {storeName}. Kasir menghubungi nomor WhatsApp ini bila barang sudah disiapkan.
                </p>
                <label className="block text-sm">
                  <span className="font-medium">Nama penerima</span>
                  <input
                    ref={nameRef}
                    value={contact.recipientName}
                    onChange={(event) => setContact((current) => ({ ...current, recipientName: event.target.value }))}
                    autoComplete="name"
                    maxLength={80}
                    aria-invalid={Boolean(fieldErrors.recipientName)}
                    className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 outline-none focus:border-primary"
                  />
                  {fieldErrors.recipientName ? <span className="mt-1 block text-xs text-danger">{fieldErrors.recipientName}</span> : null}
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Nomor WhatsApp</span>
                  <input
                    value={contact.phone}
                    onChange={(event) => setContact((current) => ({ ...current, phone: event.target.value }))}
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="0812 3456 7890"
                    maxLength={20}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    className="mt-1 w-full rounded-lg border border-line bg-canvas px-3 py-2 outline-none focus:border-primary"
                  />
                  {fieldErrors.phone ? <span className="mt-1 block text-xs text-danger">{fieldErrors.phone}</span> : null}
                </label>
                <label className="block text-sm">
                  <span className="font-medium">Catatan untuk toko <span className="font-normal text-muted">(opsional)</span></span>
                  <textarea
                    value={contact.note ?? ""}
                    onChange={(event) => setContact((current) => ({ ...current, note: event.target.value }))}
                    rows={2}
                    maxLength={280}
                    placeholder="Mis. diambil sore, tolong dibungkus kado"
                    className="mt-1 w-full resize-none rounded-lg border border-line bg-canvas px-3 py-2 outline-none focus:border-primary"
                  />
                  {fieldErrors.note ? <span className="mt-1 block text-xs text-danger">{fieldErrors.note}</span> : null}
                </label>
              </fieldset>

              {error ? (
                <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              ) : null}
            </div>

            <footer data-tour="cashier-pay" className="space-y-2 border-t border-line px-5 py-4">
              {loginHref ? (
                <Link
                  href={loginHref}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white"
                >
                  <LogIn className="size-4" aria-hidden="true" />
                  Masuk untuk membayar · {formatRupiah(total)}
                </Link>
              ) : (
                <button
                  type="submit"
                  disabled={busy || Boolean(blockedReason) || lines.length === 0}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <QrCode className="size-4" aria-hidden="true" />
                  {busy ? "Membuka pembayaran…" : `Bayar sekarang · ${formatRupiah(total)}`}
                </button>
              )}
              <p className="text-center text-xs text-muted">
                {blockedReason ??
                  (loginHref
                    ? "Masuk atau daftar dulu untuk membayar. Keranjangmu tetap tersimpan."
                    : "QRIS, VA bank, e-wallet, dan kartu lewat Midtrans.")}
              </p>
              {!blockedReason && !loginHref ? <SandboxPaymentHint /> : null}
            </footer>
          </form>
        )}
      </section>
      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={CASHIER_TOUR_STEPS.length}
        direction={tour.direction}
        instant={tour.instant}
        targetBox={tour.targetBox}
        viewport={tour.viewport}
        onNext={() => tour.next()}
        onPrev={() => tour.prev()}
        onGoTo={tour.goTo}
        onSkip={tour.skip}
      />
    </div>
  );
}

function Receipt({ order, storeId, onDone }: { order: Order; storeId?: string; onDone: () => void }) {
  const paid = order.status === "paid";
  const pending = order.status === "pending";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas-soft px-4 py-3">
          {paid ? (
            <CheckCircle2 className="size-8 shrink-0 text-primary" aria-hidden="true" />
          ) : (
            <Clock3 className="size-8 shrink-0 text-muted" aria-hidden="true" />
          )}
          <div>
            <p className="text-base font-semibold" aria-live="polite">
              {paid ? "LUNAS" : pending ? "Menunggu konfirmasi pembayaran" : "Pembayaran tidak berhasil"}
            </p>
            <p className="text-xs text-muted">
              {paid
                ? "Virty membungkus belanjaan Anda. Terima kasih sudah berbelanja!"
                : pending
                  ? "Selesaikan pembayaran di aplikasi bank/e-wallet. Status diperbarui otomatis."
                  : "Silakan coba bayar lagi dari menu Pesanan & Voucher."}
            </p>
          </div>
        </div>

        {pending ? <SandboxPaymentHint /> : null}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted">Kode pesanan</dt>
          <dd className="text-right font-medium tabular-nums">{order.code}</dd>
          {order.recipient_name ? (
            <>
              <dt className="text-muted">Penerima</dt>
              <dd className="text-right">{order.recipient_name}</dd>
            </>
          ) : null}
          <dt className="text-muted">Pengambilan</dt>
          <dd className="text-right">Ambil di toko</dd>
        </dl>

        <ul className="divide-y divide-line border-y border-line text-sm">
          {order.items.map((item) => (
            <li key={`${item.product_id}-${item.selected_size}-${item.selected_color}`} className="flex justify-between gap-3 py-2">
              <span className="min-w-0">
                <span className="font-medium">{item.product_name}</span>
                <span className="text-muted">
                  {" "}
                  · {[item.selected_color, item.selected_size].filter(Boolean).join(" · ") || "—"} ×{item.quantity}
                </span>
              </span>
              <span className="shrink-0 tabular-nums">{formatRupiah(item.line_total)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 text-sm">
          {order.discount_total > 0 ? (
            <div className="flex justify-between">
              <dt className="text-muted">Hemat</dt>
              <dd className="tabular-nums text-primary">-{formatRupiah(order.discount_total)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between text-base font-semibold">
            <dt>Total</dt>
            <dd className="tabular-nums">{formatRupiah(order.total)}</dd>
          </div>
        </dl>
      </div>

      <footer className="grid gap-2 border-t border-line px-5 py-4 sm:grid-cols-2">
        <Link
          href={`/pesanan/${encodeURIComponent(order.code)}`}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white"
        >
          <QrCode className="size-4" aria-hidden="true" /> {paid ? "Lihat voucher QR" : "Lihat pesanan"}
        </Link>
        {storeId ? (
          <Link
            href="/dashboard"
            onClick={() => setPendingMapFocus(storeId, true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-line px-4 py-3 text-sm font-semibold"
          >
            <Star className="size-4" aria-hidden="true" /> Beri ulasan toko
          </Link>
        ) : null}
        <button
          type="button"
          onClick={onDone}
          className="inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium text-muted hover:bg-canvas-soft sm:col-span-2"
        >
          <ShoppingBag className="size-4" aria-hidden="true" /> Lanjut belanja
        </button>
      </footer>
    </div>
  );
}
