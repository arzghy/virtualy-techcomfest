import type { NextConfig } from "next";

// Header keamanan untuk semua halaman.
// CSP sengaja belum membatasi script-src/connect-src: Midtrans Snap, Supabase,
// tile peta, dan model 3D memuat dari banyak domain. Yang dikunci di sini adalah
// hal yang tidak dipakai aplikasi sama sekali (plugin, <base>, form ke domain lain)
// dan larangan halaman kita dimuat dalam iframe situs lain (clickjacking).
const contentSecurityPolicy = [
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    // Kamera: fitting room & scan voucher. Mikrofon: Virty. Lokasi: peta toko.
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(self), usb=(), serial=(), browsing-topics=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
