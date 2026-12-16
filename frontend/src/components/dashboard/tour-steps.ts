// Definisi urutan langkah panduan interaktif peta dan kontrol utama Dashboard Virtualy.
export type TourPlacement = "center" | "bottom" | "right" | "left" | "top";

export interface DashboardTourStep {
  id: string;
  badge: string;
  title: string;
  description: string;
  tip: string;
  selector: string | null;
  mobileSelector?: string;
  placement: TourPlacement;
  requiresSidebar?: boolean;
  padding?: number;
  radius?: number;
}

export const TOUR_STORAGE_KEY = "virtualy.dashboard.tour.v1";

export function buildDashboardTourSteps(hasOwnStore: boolean): DashboardTourStep[] {
  return [
    {
      id: "welcome",
      badge: "Panduan Singkat",
      title: "Selamat datang di Peta Toko Virtualy",
      description:
        "Kenali fungsi setiap tombol di dashboard—mulai dari mencari butik UMKM di peta 3D, mengelola tokomu, hingga bertanya ke asisten Virty.",
      tip: "Gunakan tombol Lanjut atau panah kanan (→) di keyboard untuk berpindah, atau tekan Lewati kapan saja.",
      selector: null,
      placement: "center",
    },
    {
      id: "map-search",
      badge: "Pencarian & Wilayah",
      title: "Cari toko atau pindah ke kota lain",
      description:
        "Ketik nama toko atau alamat untuk langsung menyorot pin-nya, atau pilih kota dan kabupaten lewat tombol Kab/Kota Indonesia untuk menerbangkan peta ke wilayah tersebut.",
      tip: "Pilihan hasil pencarian langsung memusatkan peta dan membuka kartu detail toko.",
      selector: '[data-tour="map-search"]',
      placement: "bottom",
      padding: 6,
      radius: 26,
    },
    {
      id: "sidebar-actions",
      badge: hasOwnStore ? "Toko Saya" : "Buka Toko",
      title: hasOwnStore ? "Kelola toko & saring cepat" : "Buka toko baru & saring cepat",
      description: hasOwnStore
        ? "Tombol utama ini langsung mengarahkanmu ke produk, profil, atau desain 3D tokomu. Di bawahnya, saring toko Terdekat dari posisimu atau berdasarkan Rating minimal."
        : "Klik Buat toko untuk menaruh pin butikmu sendiri di peta Virtualy. Di bawahnya tersedia tombol Terdekat dan filter Rating (Semua, 4,0+, 4,5+).",
      tip: "Aktifkan Terdekat agar daftar dan jarak diurutkan otomatis dari lokasimu saat ini.",
      selector: '[data-tour="sidebar-actions"]',
      placement: "right",
      requiresSidebar: true,
      padding: 8,
      radius: 16,
    },
    {
      id: "store-sheet",
      badge: "Daftar Toko",
      title: "Jelajahi daftar toko & masuk ruang 3D",
      description:
        "Semua toko dikelompokkan per wilayah dan bisa disaring menurut kota atau diurutkan (Kota A–Z, Kota Z–A, Rating). Klik satu toko lalu pilih Kunjungi toko untuk masuk ke butik 3D.",
      tip: "Pemilik toko juga bisa menulis ulasan, mengedit profil, atau membuka Desain 3D dari popup pin toko.",
      selector: '[data-tour="store-sheet"]',
      placement: "right",
      requiresSidebar: true,
      padding: 4,
      radius: 20,
    },
    {
      id: "map-controls",
      badge: "Kontrol Peta 3D",
      title: "Atur zoom, kompas, mode 3D & lokasimu",
      description:
        "Gunakan tombol + / − untuk zoom, ikon kompas untuk mengarahkan ulang peta, tombol 3D untuk memiringkan gedung 3D kota, dan ikon bidik untuk melompat ke lokasimu.",
      tip: "Menahan klik kanan atau dua jari di peta juga memungkinkanmu memutar sudut pandang secara bebas.",
      selector: ".dashboard-map-stage .maplibregl-ctrl-top-right",
      placement: "left",
      padding: 6,
      radius: 12,
    },
    {
      id: "account-menu",
      badge: "Akun & Voucher",
      title: "Profil, pesanan, tukar voucher & tema",
      description:
        "Buka menu akun untuk melihat Profil & analitik penjualan, cek Pesanan & voucher pembeli, pindai atau Tukar voucher QR di kasir butik, serta ganti mode pagi/malam atau putar ulang panduan ini.",
      tip: "Ikon tanda tanya (?) di header selalu tersedia kalau kamu ingin mengulang tur ini.",
      selector: '[data-tour="account-menu-desktop"]',
      mobileSelector: '[data-tour="account-menu-mobile"]',
      placement: "bottom",
      padding: 6,
      radius: 999,
    },
    {
      id: "virty-assistant",
      badge: "Asisten Virty AI",
      title: "Minta bantuan Virty lewat teks atau suara",
      description:
        "Klik ikon Virty di pojok kanan bawah untuk mencari produk dan toko terdekat lewat percakapan atau mikrofon, bahkan membantu pemilik toko menambah produk dan memperbarui stok.",
      tip: "Coba ketik atau ucapkan: “Cari kemeja di bawah 150rb” atau “Toko terdekat dariku”.",
      selector: '[data-tour="virty-launcher"]',
      placement: "top",
      padding: 8,
      radius: 999,
    },
  ];
}
