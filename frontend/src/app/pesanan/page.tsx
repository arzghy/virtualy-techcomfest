import type { Metadata } from "next";
import { MyOrders } from "@/components/payment/MyOrders";
import { PaymentShell } from "@/components/payment/PaymentShell";

export const metadata: Metadata = {
  title: "Pesanan & Voucher",
};

export default function OrdersPage() {
  return (
    <PaymentShell title="Pesanan & voucher saya" virtyView="orders">
      <MyOrders />
    </PaymentShell>
  );
}
