// Langkah panduan interaktif untuk halaman Profil, Tukar Voucher Pemilik, Pesanan, dan Resi Pembeli.
import type { TourStep } from "./types";

export const PROFILE_TOUR_KEY = "virtualy.tour.profile.v1";
export const VOUCHER_TOUR_KEY = "virtualy.tour.voucher.v1";
export const ORDERS_TOUR_KEY = "virtualy.tour.orders.v1";
export const RECEIPT_TOUR_KEY = "virtualy.tour.receipt.v1";

export function buildProfileTourSteps(isOwner: boolean): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "profile-hero",
      badge: "Profil Akun",
      title: "Ringkasan akun dan peran Virtualy Anda",
      description:
        "Kartu ini menampilkan identitas akun Google Anda, status peran (Pembeli atau Pemilik toko), serta jumlah butik yang sedang terdaftar atas nama Anda.",
      tip: "Klik tombol ? di header kapan saja jika ingin mengulang panduan halaman ini.",
      selector: '[data-tour="profile-hero"]',
      placement: "bottom",
      padding: 6,
      radius: 18,
      scrollIntoView: true,
    },
    {
      id: "profile-orders",
      badge: "Pesanan & Voucher",
      title: "Pantau transaksi terbaru dan voucher aktif",
      description:
        "Lihat daftar pesanan terakhir Anda atau klik Lihat semua untuk membuka halaman riwayat lengkap beserta kode QR pengambilan di toko.",
      tip: "Setiap pembayaran lunas otomatis menghasilkan satu voucher QR untuk ditukarkan di butik fisik.",
      selector: '[data-tour="profile-orders"]',
      placement: "right",
      padding: 8,
      radius: 16,
      scrollIntoView: true,
    },
    {
      id: "profile-store",
      badge: "Toko Saya",
      title: isOwner ? "Akses cepat kelola toko 3D & voucher" : "Buka butik UMKM milikmu di peta",
      description: isOwner
        ? "Masuk ke ruang 3D tokomu, ubah tata warna dan desain interior lewat Desain 3D, atau langsung buka halaman Tukar voucher untuk melayani pembeli."
        : "Belum punya butik sendiri? Tekan Buat toko di peta untuk menaruh pin usahamu dan memajang pakaian dari foto biasa.",
      tip: isOwner
        ? "Semua perubahan desain dan produk di ruang 3D tersinkron langsung dengan pengunjung dari peta."
        : "Anda tidak perlu membuat model 3D sendiri, foto produk otomatis diterapkan ke rak virtual.",
      selector: '[data-tour="profile-store"]',
      placement: "left",
      padding: 8,
      radius: 16,
      scrollIntoView: true,
    },
  ];

  if (isOwner) {
    steps.push({
      id: "profile-analytics",
      badge: "Analitik Penjualan",
      title: "Pantau omzet, pesanan & performa produk",
      description:
        "Bagian ini merangkum pendapatan butik Anda, produk terlaris, serta status penukaran voucher agar Anda mudah memantau penjualan harian.",
      tip: "Data analitik diperbarui setiap kali transaksi lunas atau voucher ditukar di kasir.",
      selector: '[data-tour="profile-analytics"]',
      placement: "top",
      padding: 8,
      radius: 18,
      scrollIntoView: true,
    });
  }

  return steps;
}

export const VOUCHER_TOUR_STEPS: TourStep[] = [
  {
    id: "voucher-stats",
    badge: "Tukar Voucher",
    title: "Ringkasan pesanan siap ambil & omzet toko",
    description:
      "Pantau jumlah pesanan yang siap diambil pembeli, total voucher yang sudah ditukar, serta omzet transaksi lunas milik toko Anda.",
    tip: "Jika memiliki lebih dari satu toko, pilih tokonya pada pemilih toko tepat di atas ringkasan ini.",
    selector: '[data-tour="voucher-stats"]',
    placement: "bottom",
    padding: 6,
    radius: 14,
    scrollIntoView: true,
  },
  {
    id: "voucher-verify",
    badge: "Verifikasi Kasir",
    title: "Ketik kode atau pindai QR voucher pembeli",
    description:
      "Saat pembeli datang mengambil barang, masukkan kode voucher dari layar mereka atau tekan Pindai QR (jika didukung browser), lalu klik Konfirmasi serah terima barang.",
    tip: "Setiap voucher hanya dapat ditukarkan satu kali sehingga transaksi aman dari penukaran ganda.",
    selector: '[data-tour="voucher-verify"]',
    placement: "bottom",
    padding: 6,
    radius: 14,
    scrollIntoView: true,
  },
  {
    id: "voucher-history",
    badge: "Riwayat Toko",
    title: "Daftar seluruh pesanan masuk butik Anda",
    description:
      "Cek siapa penerima pesanan, kode voucher, nominal transaksi, serta status apakah barang masih menunggu diambil atau sudah diserahkan.",
    tip: "Anda juga bisa memverifikasi atau menukar voucher lewat obrolan Virty.",
    selector: '[data-tour="voucher-history"]',
    placement: "top",
    padding: 6,
    radius: 14,
    scrollIntoView: true,
  },
];

export function buildOrdersTourSteps(hasOrders: boolean): TourStep[] {
  if (!hasOrders) {
    return [
      {
        id: "orders-empty",
        badge: "Pesanan & Voucher",
        title: "Semua resi & voucher ambil di toko ada di sini",
        description:
          "Setelah Anda memilih pakaian di toko 3D dan menyelesaikan pembayaran, status pesanan beserta kode QR voucher akan muncul otomatis di halaman ini.",
        tip: "Klik Jelajahi toko di peta untuk mulai memilih koleksi dari butik terdekat.",
        selector: null,
        placement: "center",
      },
    ];
  }

  return [
    {
      id: "orders-summary",
      badge: "Ringkasan Belanja",
      title: "Pantau total pesanan & voucher siap ditukar",
      description:
        "Lihat sekilas berapa banyak pesanan Anda, jumlah voucher aktif yang siap dibawa ke butik, serta total nominal belanja yang sudah lunas.",
      tip: "Voucher aktif berarti barang Anda siap diambil kapan saja di toko fisik sebelum masa berlaku habis.",
      selector: '[data-tour="orders-summary"]',
      placement: "bottom",
      padding: 6,
      radius: 18,
      scrollIntoView: true,
    },
    {
      id: "orders-list",
      badge: "Riwayat Transaksi",
      title: "Buka pesanan untuk melihat QR & kode voucher",
      description:
        "Klik salah satu kartu pesanan untuk membuka halaman resi lengkap berisi kode QR, tombol cetak, rute ke lokasi toko, serta tombol lanjut bayar bila masih menunggu.",
      tip: "Anda juga bisa memantau status pembayaran atau meminta rincian pesanan langsung lewat Virty.",
      selector: '[data-tour="orders-list"]',
      placement: "top",
      padding: 6,
      radius: 18,
      scrollIntoView: true,
    },
  ];
}

export function buildReceiptTourSteps(hasVoucher: boolean): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "receipt-status",
      badge: "Status Pesanan",
      title: "Status pembayaran & penukaran voucher",
      description:
        "Bagian ini memperbarui status pembayaran secara otomatis. Jika pembayaran masih tertunda, gunakan tombol Lanjutkan bayar atau Cek status pembayaran.",
      tip: "Tidak perlu mengunggah bukti transfer manual, Midtrans memverifikasi transaksi secara otomatis.",
      selector: '[data-tour="receipt-status"]',
      placement: "bottom",
      padding: 6,
      radius: 14,
      scrollIntoView: true,
    },
  ];

  if (hasVoucher) {
    steps.push({
      id: "receipt-voucher",
      badge: "Voucher QR",
      title: "Tunjukkan QR atau salin kode ke kasir butik",
      description:
        "Perlihatkan kode QR ini saat mengambil pakaian di toko fisik, salin kodenya dengan satu klik, atau simpan QR/PDF lewat tombol Cetak dan Simpan QR.",
      tip: "Voucher ini berlaku satu kali penukaran untuk pesanan yang tertera di bawah.",
      selector: '[data-tour="receipt-voucher"]',
      placement: "bottom",
      padding: 6,
      radius: 14,
      scrollIntoView: true,
    });
  }

  steps.push({
    id: "receipt-pickup",
    badge: "Lokasi Butik",
    title: "Rute ke toko & beri ulasan setelah lunas",
    description:
      "Gunakan Lihat di peta atau Rute Google Maps untuk menuju butik fisik. Setelah pembayaran lunas, Anda juga bisa langsung memberi rating untuk toko tersebut.",
    tip: "Rincian barang dan diskon tercatat lengkap di bagian bawah resi ini.",
    selector: '[data-tour="receipt-pickup"]',
    placement: "top",
    padding: 6,
    radius: 14,
    scrollIntoView: true,
  });

  return steps;
}
