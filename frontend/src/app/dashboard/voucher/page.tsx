import type { Metadata } from "next";
import { PaymentShell } from "@/components/payment/PaymentShell";
import { VoucherDesk } from "@/components/payment/VoucherDesk";
import { VOUCHER_TOUR_KEY } from "@/components/tour/account-tour-steps";

export const metadata: Metadata = {
  title: "Tukar Voucher",
};

export default function VoucherPage() {
  return (
    <PaymentShell
      title="Verifikasi & tukar voucher"
      backHref="/profile"
      backLabel="Kembali ke profil"
      virtyView="voucher"
      tourKey={VOUCHER_TOUR_KEY}
    >
      <VoucherDesk />
    </PaymentShell>
  );
}
