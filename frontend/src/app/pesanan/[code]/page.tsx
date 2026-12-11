import type { Metadata } from "next";
import { OrderReceipt } from "@/components/payment/OrderReceipt";
import { PaymentShell } from "@/components/payment/PaymentShell";

export const metadata: Metadata = {
  title: "Resi & Voucher",
};

export default async function OrderPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PaymentShell title="Resi & voucher" backHref="/pesanan" backLabel="Semua pesanan">
      <OrderReceipt code={decodeURIComponent(code)} />
    </PaymentShell>
  );
}
