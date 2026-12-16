import type { Metadata } from "next";
import { OrderReceipt } from "@/components/payment/OrderReceipt";
import { PaymentShell } from "@/components/payment/PaymentShell";
import { RECEIPT_TOUR_KEY } from "@/components/tour/account-tour-steps";

export const metadata: Metadata = {
  title: "Resi & Voucher",
};

export default async function OrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PaymentShell title="Resi & voucher" backHref="/pesanan" backLabel="Semua pesanan" tourKey={RECEIPT_TOUR_KEY}>
      <OrderReceipt code={decodeURIComponent(code)} />
    </PaymentShell>
  );
}
