import type { Metadata } from "next";
import { MyOrders } from "@/components/payment/MyOrders";
import { PaymentShell } from "@/components/payment/PaymentShell";
import { ORDERS_TOUR_KEY } from "@/components/tour/account-tour-steps";

export const metadata: Metadata = {
  title: "Pesanan & Voucher",
};

export default function OrdersPage() {
  return (
    <PaymentShell
      title="Pesanan & voucher saya"
      description="Pantau pembayaran, lihat rincian belanja, dan buka voucher untuk ditukarkan di toko."
      virtyView="orders"
      tourKey={ORDERS_TOUR_KEY}
    >
      <MyOrders enableTour />
    </PaymentShell>
  );
}
