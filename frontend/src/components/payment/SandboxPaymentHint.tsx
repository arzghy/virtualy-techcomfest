import { ExternalLink } from "lucide-react";
import { isSandboxPayment } from "@/payment/orders";

const SIMULATOR_URL = "https://simulator.sandbox.midtrans.com/";

/**
 * Petunjuk mode uji: popup Midtrans Sandbox tidak terhubung ke bank sungguhan,
 * jadi pembayaran diselesaikan di simulator Midtrans. Tidak tampil di produksi.
 */
export function SandboxPaymentHint({ className = "" }: { className?: string }) {
  if (!isSandboxPayment()) return null;
  return (
    <div className={`rounded-lg border border-line bg-canvas-soft px-3 py-2 text-left text-xs leading-relaxed text-muted ${className}`}>
      <p className="font-semibold text-ink">Mode uji (Midtrans Sandbox), tanpa uang sungguhan</p>
      <p className="mt-1">
        Setelah popup Midtrans muncul, pilih <strong>Virtual account</strong> lalu salin nomor VA-nya. Bayar di{" "}
        <a
          href={SIMULATOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-medium text-primary underline underline-offset-2"
        >
          simulator Midtrans
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
        : pilih bank yang sama, tempel nomor VA, tekan <strong>Inquire</strong>, lalu <strong>Pay</strong>. Status
        berubah menjadi Lunas otomatis.
      </p>
    </div>
  );
}
