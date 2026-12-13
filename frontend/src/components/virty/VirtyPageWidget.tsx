"use client";

import { VirtyWidget } from "./VirtyWidget";
import type { VirtyContext } from "@/virty/virty-api";

/**
 * Widget Virty untuk halaman statis (profil, pesanan, voucher) yang dirender
 * dari server component: konteks layarnya tetap, tanpa aksi khusus halaman.
 * Navigasi antarhalaman ditangani fallback widget itu sendiri.
 */
export function VirtyPageWidget({
  view,
  anchorClassName,
}: {
  view: VirtyContext["active_view"];
  anchorClassName?: string;
}) {
  return <VirtyWidget getContext={() => ({ active_view: view })} anchorClassName={anchorClassName} />;
}