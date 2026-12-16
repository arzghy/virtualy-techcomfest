"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, CameraOff, PackageCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";
import { loadStores, type StoreRecord } from "@/dashboard/stores";
import { formatRupiah } from "@/store3d/catalog";
import {
  ORDER_STATUS_LABEL,
  VOUCHER_STATUS_LABEL,
  formatDateTime,
  isPaymentEnabled,
  listStoreOrders,
  redeemVoucher,
  verifyVoucher,
  type Order,
} from "@/payment/orders";
import { SpotlightTour } from "@/components/tour/SpotlightTour";
import { useSpotlightTour } from "@/components/tour/useSpotlightTour";
import { VOUCHER_TOUR_KEY, VOUCHER_TOUR_STEPS } from "@/components/tour/account-tour-steps";
import { Notice, StatusText, actionClass, primaryActionClass } from "./PaymentShell";

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function barcodeDetector(): BarcodeDetectorCtor | null {
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return ctor ?? null;
}

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

/** Panel pemilik toko: cek voucher lewat QR/kode lalu konfirmasi serah terima barang. */
export function VoucherDesk() {
  const enabled = isPaymentEnabled();
  const [stores, setStores] = useState<StoreRecord[] | null>(null);
  const [storeId, setStoreId] = useState<string>("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [input, setInput] = useState("");
  const [checked, setChecked] = useState<{ order: Order; canRedeem: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanSupported, setScanSupported] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const tour = useSpotlightTour({
    storageKey: VOUCHER_TOUR_KEY,
    steps: VOUCHER_TOUR_STEPS,
    blocked: !enabled || stores === null || stores.length === 0,
  });

  useEffect(() => {
    setScanSupported(Boolean(barcodeDetector()) && Boolean(navigator.mediaDevices?.getUserMedia));
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    (async () => {
      try {
        const userId = hasSupabaseConfig() ? (await createClient().auth.getUser()).data.user?.id : undefined;
        const mine = (await loadStores()).filter((store) => store.owner_id === userId);
        if (!active) return;
        setStores(mine);
        setStoreId((current) => current || mine[0]?.id || "");
      } catch (reason: unknown) {
        if (active) setError(errorMessage(reason));
      }
    })();
    return () => {
      active = false;
    };
  }, [enabled]);

  const reloadOrders = useCallback(async () => {
    if (!storeId) return;
    try {
      setOrders(await listStoreOrders(storeId));
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    }
  }, [storeId]);

  useEffect(() => {
    void reloadOrders();
  }, [reloadOrders]);

  const check = useCallback(async (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setChecked(null);
    try {
      setChecked(await verifyVoucher(value));
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, []);

  const stopScan = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  // Kamera wajib mati saat panel ditutup.
  useEffect(() => stopScan, [stopScan]);

  const startScan = async () => {
    const Detector = barcodeDetector();
    if (!Detector) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      const detector = new Detector({ formats: ["qr_code"] });
      const tick = async () => {
        if (!streamRef.current) return;
        try {
          const [found] = await detector.detect(video);
          if (found?.rawValue) {
            stopScan();
            setInput(found.rawValue);
            void check(found.rawValue);
            return;
          }
        } catch {
          // Frame belum siap; coba lagi di frame berikutnya.
        }
        window.setTimeout(() => void tick(), 250);
      };
      void tick();
    } catch {
      stopScan();
      setError("Kamera tidak dapat dibuka. Izinkan akses kamera atau ketik kode voucher.");
    }
  };

  const confirmRedeem = async () => {
    const voucherCode = checked?.order.voucher?.code;
    if (!voucherCode) return;
    setBusy(true);
    setError(null);
    try {
      const order = await redeemVoucher(voucherCode);
      setChecked({ order, canRedeem: false });
      setNotice(`Voucher ${voucherCode} ditandai sudah ditukar. Serahkan barang ke ${order.buyer_name}.`);
      void reloadOrders();
    } catch (reason: unknown) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void check(input);
  };

  if (!enabled) return <Notice>Pembayaran online belum diaktifkan di server ini, jadi belum ada voucher untuk ditukar.</Notice>;
  if (!stores) return error ? <Notice tone="danger">{error}</Notice> : <Notice>Memuat toko Anda</Notice>;
  if (stores.length === 0) return <Notice>Anda belum memiliki toko. Buat toko dari peta terlebih dahulu.</Notice>;

  const ready = orders.filter((order) => order.voucher?.status === "active").length;
  const redeemed = orders.filter((order) => order.voucher?.status === "redeemed").length;
  const revenue = orders.filter((order) => order.status === "paid").reduce((sum, order) => sum + order.total, 0);
  const checkedOrder = checked?.order;

  return (
    <div className="space-y-5">
      {stores.length > 1 ? (
        <label className="block text-sm">
          <span className="text-muted">Toko</span>
          <select
            value={storeId}
            onChange={(event) => {
              setStoreId(event.target.value);
              setChecked(null);
            }}
            className="mt-1 min-h-10 w-full rounded-lg border border-line bg-surface px-3 focus-visible:outline-2 focus-visible:outline-primary"
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <dl data-tour="voucher-stats" className="grid grid-cols-3 gap-3">
        {[
          ["Siap diambil", String(ready)],
          ["Sudah ditukar", String(redeemed)],
          ["Omzet lunas", formatRupiah(revenue)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-line bg-surface px-4 py-3">
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-1 text-lg font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section data-tour="voucher-verify" className="rounded-xl border border-line bg-surface p-6">
        <h2 className="font-medium">Cek voucher pembeli</h2>
        <p className="mt-1 text-sm text-muted">Ketik kode dari layar pembeli atau pindai QR-nya</p>
        <form onSubmit={submit} className="mt-3 flex flex-wrap gap-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Kode voucher"
            autoComplete="off"
            spellCheck={false}
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 font-mono uppercase tracking-wider placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus-visible:outline-2 focus-visible:outline-primary"
            aria-label="Kode voucher"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className={primaryActionClass}
          >
            Cek voucher
          </button>
          {scanSupported ? (
            <button
              type="button"
              onClick={() => (scanning ? stopScan() : void startScan())}
              className={actionClass}
            >
              {scanning ? (
                <CameraOff className="size-4" strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Camera className="size-4" strokeWidth={1.6} aria-hidden="true" />
              )}
              {scanning ? "Berhenti" : "Pindai QR"}
            </button>
          ) : null}
        </form>
        {!scanSupported ? (
          <p className="mt-2 text-xs text-muted">Browser ini belum mendukung pemindai QR bawaan. Ketik kode voucher dari layar pembeli.</p>
        ) : null}
        <video
          ref={videoRef}
          hidden={!scanning}
          muted
          playsInline
          className="mt-3 aspect-video w-full rounded-lg bg-black object-cover"
        />

        {error ? <div className="mt-3"><Notice tone="danger">{error}</Notice></div> : null}
        {notice ? <div className="mt-3"><Notice tone="success">{notice}</Notice></div> : null}

        {checkedOrder ? (
          <div className="mt-4 space-y-3 rounded-lg border border-line p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">{checkedOrder.buyer_name}</p>
              <p className="text-xs text-muted tabular-nums">{checkedOrder.code}</p>
            </div>
            {checkedOrder.recipient_name ? (
              <div className="rounded-lg bg-canvas-soft px-3 py-2 text-sm">
                <p>
                  Diambil oleh <span className="font-medium">{checkedOrder.recipient_name}</span>
                  {checkedOrder.recipient_phone ? (
                    <>
                      {" · "}
                      <a
                        href={`https://wa.me/${checkedOrder.recipient_phone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        +{checkedOrder.recipient_phone}
                      </a>
                    </>
                  ) : null}
                </p>
                {checkedOrder.buyer_note ? <p className="mt-1 text-muted">Catatan: {checkedOrder.buyer_note}</p> : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <StatusText tone={checkedOrder.status === "paid" ? "good" : checkedOrder.status === "pending" ? "wait" : "muted"}>
                {ORDER_STATUS_LABEL[checkedOrder.status]}
              </StatusText>
              {checkedOrder.voucher ? (
                <StatusText tone={checkedOrder.voucher.status === "active" ? "good" : "muted"}>
                  {VOUCHER_STATUS_LABEL[checkedOrder.voucher.status]}
                  {checkedOrder.voucher.redeemed_at ? ` · ${formatDateTime(checkedOrder.voucher.redeemed_at)}` : ""}
                </StatusText>
              ) : null}
            </div>
            <ul className="divide-y divide-line border-y border-line text-sm">
              {checkedOrder.items.map((item) => (
                <li key={`${item.product_id}-${item.selected_size}-${item.selected_color}`} className="flex justify-between gap-4 py-2">
                  <span>
                    <span className="font-medium">{item.product_name}</span>
                    <span className="text-muted"> · {[item.selected_color, item.selected_size].filter(Boolean).join(" · ") || "—"}</span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">×{item.quantity}</span>
                </li>
              ))}
            </ul>
            {checked?.canRedeem ? (
              <button
                type="button"
                onClick={() => void confirmRedeem()}
                disabled={busy}
                className={`${primaryActionClass} w-full justify-center`}
              >
                <PackageCheck className="size-4" strokeWidth={1.6} aria-hidden="true" />
                Konfirmasi serah terima barang
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      <section data-tour="voucher-history" className="rounded-xl border border-line bg-surface">
        <h2 className="px-6 pt-5 text-sm font-medium text-muted">Riwayat pesanan toko</h2>
        {orders.length === 0 ? (
          <p className="px-6 pb-5 pt-2 text-sm text-muted">Belum ada pesanan masuk.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-t border-line">
            {orders.map((order) => (
              <li key={order.code} className="flex items-center justify-between gap-4 px-6 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{order.recipient_name || order.buyer_name}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(order.created_at)} · {order.voucher?.code ?? order.code}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="tabular-nums">{formatRupiah(order.total)}</p>
                  <StatusText
                    tone={
                      order.voucher?.status === "active" ? "good" : !order.voucher && order.status === "pending" ? "wait" : "muted"
                    }
                  >
                    <span className="text-xs">
                      {order.voucher ? VOUCHER_STATUS_LABEL[order.voucher.status] : ORDER_STATUS_LABEL[order.status]}
                    </span>
                  </StatusText>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SpotlightTour
        open={tour.open}
        step={tour.currentStep}
        stepIndex={tour.stepIndex}
        totalSteps={VOUCHER_TOUR_STEPS.length}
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
