import type { Metadata } from "next";
import { PaymentShell } from "@/components/payment/PaymentShell";
import { VoucherDesk } from "@/components/payment/VoucherDesk";

export const metadata: Metadata = {
  title: "Tukar Voucher",
};

export default function VoucherPage() {
  return (
    <PaymentShell title="Verifikasi & tukar voucher" backHref="/dashboard" backLabel="Kembali ke peta" virtyView="voucher">
      <VoucherDesk />
    </PaymentShell>
  );
}
