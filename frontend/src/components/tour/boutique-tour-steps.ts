// Langkah panduan interaktif untuk Toko Virtual 3D (termasuk Demo Landing) dan Ruang Coba.
import type { TourStep } from "./types";

export const BOUTIQUE_TOUR_KEY = "virtualy.tour.boutique.v1";
export const BOUTIQUE_DEMO_TOUR_KEY = "virtualy.tour.boutique-demo.v1";
export const TRYON_TOUR_KEY = "virtualy.tour.tryon.v1";

export function buildBoutiqueTourSteps({
  embedded,
  canEdit,
  isStore,
}: {
  embedded: boolean;
  canEdit: boolean;
  isStore: boolean;
}): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "boutique-welcome",
      badge: embedded ? "Demo Butik 3D" : isStore ? "Butik Virtual 3D" : "Simulasi Butik 3D",
      title: "Selamat datang di dalam toko virtual",
      description:
        "Anda berada di sudut pandang orang pertama. Di komputer, gerakkan mouse untuk menoleh dan pakai W A S D untuk berjalan. Di layar sentuh, geser layar dan gunakan joystick kiri bawah.",
      tip: "Tekan Esc kapan saja di komputer jika ingin melepas kursor untuk menekan tombol menu di layar.",
      selector: null,
      placement: "center",
    },
    {
      id: "boutique-controls",
      badge: "Navigasi & Rak",
      title: "Dekati rak untuk melihat dan mengambil pakaian",
      description:
        "Berjalan mendekat hingga berjarak 2 meter dari pakaian, lalu klik model 3D untuk membuka detail harga, pilih ukuran, masukkan ke keranjang, atau langsung bawa ke ruang coba.",
      tip: "Anda bisa menekan tombol Q / E untuk memutar tubuh ke kiri-kanan dan Shift untuk berjalan lebih cepat.",
      selector: '[data-tour="boutique-controls"]',
      mobileSelector: '[data-tour="boutique-mobile-empty"]',
      placement: "top",
      padding: 8,
      radius: 16,
    },
    {
      id: "boutique-cart",
      badge: "Keranjang & Kasir",
      title: "Kelola keranjang, ruang coba & meja kasir",
      description:
        "Klik ikon Keranjang (atau tekan F) untuk melihat barang pilihanmu. Berjalanlah ke bilik cermin untuk Masuk ruang coba, atau ke meja kasir untuk checkout dan mendapatkan voucher QR.",
      tip: isStore
        ? "Pembayaran selesai di kasir akan otomatis menerbitkan resi dan voucher QR untuk diambil di butik fisik."
        : "Di mode simulasi ini Anda bisa bebas mencoba memasukkan koleksi ke keranjang hingga melihat alur checkout.",
      selector: '[data-tour="boutique-cart"]',
      placement: "bottom",
      padding: 6,
      radius: 14,
    },
  ];

  if (canEdit) {
    steps.push({
      id: "boutique-owner-tools",
      badge: isStore ? "Alat Pemilik Toko" : "Kustomisasi Demo",
      title: isStore ? "Tambah produk & atur desain 3D butik" : "Ubah koleksi & desain ruangan 3D",
      description: isStore
        ? "Gunakan ikon palet untuk mengganti warna dinding, lantai, dan pencahayaan butik, atau tombol + untuk menambah pakaian baru langsung dari foto produk."
        : "Coba muat ulang koleksi contoh, kosongkan rak, ganti nuansa interior lewat ikon palet, atau tambahkan pakaian kustom lewat tombol +.",
      tip: "Warna dan motif dari foto produk otomatis ditempelkan ke model pakaian 3D di rak.",
      selector: '[data-tour="boutique-owner-tools"]',
      placement: "bottom",
      padding: 6,
      radius: 14,
    });
  }

  steps.push({
    id: "boutique-view-tools",
    badge: "Kendali & Tema",
    title: "Ganti mode kontrol, suasana & panduan",
    description:
      "Atur mode input antara Otomatis, Sentuh, atau Keyboard + mouse, ganti pencahayaan Pagi / Malam, atau tekan tombol ? di sini kapan saja untuk memutar ulang panduan.",
    tip: "Mode Malam menyalakan lampu sorot butik secara otomatis, selamat menjelajah!",
    selector: '[data-tour="boutique-view-tools"]',
    placement: "bottom",
    padding: 6,
    radius: 14,
  });

  return steps;
}

export function buildTryOnTourSteps(mode: "photo" | "camera"): TourStep[] {
  return [
    {
      id: "tryon-welcome",
      badge: "Ruang Coba",
      title: "Padu padankan koleksi sebelum membeli",
      description:
        "Di ruang coba Virtualy Anda bisa menguji kecocokan pakaian lewat dua cara: unggah foto seluruh badan dengan AI atau nyalakan cermin kamera langsung.",
      tip: "Satu atasan, satu bawahan, dan satu sepatu dapat dipasang bersamaan untuk melihat keseluruhan gaya.",
      selector: null,
      placement: "center",
    },
    {
      id: "tryon-mode",
      badge: "Mode Coba",
      title: "Pilih halaman Foto atau Kamera",
      description:
        "Halaman Foto memasang pakaian pilihan ke foto pribadi Anda secara realistis. Halaman Kamera membuka cermin langsung dari kamera perangkat Anda.",
      tip: "Ganti halaman kapan saja tanpa kehilangan daftar barang di keranjang Anda.",
      selector: '[data-tour="tryon-mode"]',
      placement: "bottom",
      padding: 6,
      radius: 14,
    },
    {
      id: "tryon-stage",
      badge: mode === "photo" ? "Pratinjau Foto" : "Cermin Kamera",
      title: mode === "photo" ? "Unggah & potong foto seluruh badan Anda" : "Nyalakan kamera cermin",
      description:
        mode === "photo"
          ? "Pilih foto berdiri tegak menghadap kamera dengan cahaya terang, lalu potong ke bingkai 3:4. Gunakan tombol di bawah foto untuk memotong ulang, mengganti, atau menyimpan hasil."
          : "Klik Nyalakan kamera di dalam cermin, lalu gunakan bilah kontrol di bawah cermin untuk Foto HD, Simpan foto, atau Ganti kamera.",
      tip: "Pratinjau kamera diproses langsung di perangkat Anda, video tidak pernah direkam.",
      selector: '[data-tour="tryon-stage"]',
      placement: "right",
      padding: 6,
      radius: 18,
      scrollIntoView: true,
    },
    {
      id: "tryon-picker",
      badge: "Koleksi & Keranjang",
      title: "Pilih pakaian, ukuran & masukkan keranjang",
      description:
        mode === "photo"
          ? "Pilih koleksi dari daftar ini untuk dicoba ke foto Anda, tentukan ukuran yang pas, lalu klik Masukkan ke keranjang."
          : "Klik item di keranjang untuk memakai atau melepasnya pada pratinjau cermin. Jika belum ada barang, kembali ke toko untuk memilihnya.",
      tip: "Anda juga bisa bertanya ke Virty di pojok kanan bawah untuk mencocokkan gaya pakaian lain.",
      selector: '[data-tour="tryon-picker"]',
      placement: "left",
      padding: 8,
      radius: 16,
      scrollIntoView: true,
    },
  ];
}
