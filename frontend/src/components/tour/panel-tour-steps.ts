// Definisi langkah panduan spotlight untuk panel Virty AI, Desain Toko, Tambah Produk, Profil Toko, dan Kasir.
import type { TourStep } from "./types";

export const VIRTY_TOUR_KEY = "virtualy:tour:virty-panel:v1";
export const DESIGNER_TOUR_KEY = "virtualy:tour:store-designer:v1";
export const STUDIO_TOUR_KEY = "virtualy:tour:product-studio:v1";
export const CREATE_STORE_TOUR_KEY = "virtualy:tour:create-store:v1";
export const CASHIER_TOUR_KEY = "virtualy:tour:cashier:v1";

export function buildVirtyTourSteps({
  canManageProducts,
  hasPrompts = true,
}: {
  canManageProducts: boolean;
  hasPrompts?: boolean;
}): TourStep[] {
  const steps: TourStep[] = [
    {
      id: "virty-header",
      badge: "Virty AI",
      title: "Asisten Virty siap menemani",
      description: canManageProducts
        ? "Di sini kamu bisa meminta Virty mencari tren sekaligus membantu kelola stok dan harga produkmu."
        : "Tanya Virty untuk menemukan produk, warna, ukuran, atau toko sekitar tanpa perlu menebak satu per satu.",
      tip: "Klik tombol ? kapan saja untuk memutar ulang panduan ini.",
      selector: '[data-tour="virty-header"]',
      placement: "left",
      padding: -4,
      radius: 14,
    },
  ];
  if (hasPrompts) {
    steps.push({
      id: "virty-prompts",
      badge: "Perintah Cepat",
      title: "Mulai dari contoh perintah",
      description: canManageProducts
        ? "Pilih salah satu tombol cepat di sini untuk langsung mencoba pencarian katalog atau pembaruan stok."
        : "Ketuk contoh pertanyaan agar Virty langsung mencarikan pakaian, ukuran, atau rekomendasi toko.",
      tip: "Kamu tetap bisa memodifikasi kalimat setelah mengetuk contohnya.",
      selector: '[data-tour="virty-prompts"]',
      placement: "left",
      padding: 8,
      radius: 12,
    });
  }
  steps.push({
    id: "virty-composer",
    badge: "Kirim & Suara",
    title: "Ketik, kirim foto, atau bicara",
    description:
      "Ketik pertanyaanmu langsung, lampirkan foto referensi, atau aktifkan mikrofon untuk berbicara dengan Virty.",
    tip: "Tekan Enter untuk mengirim, atau aktifkan pembacaan jawaban di bawah.",
    selector: '[data-tour="virty-composer"]',
    placement: "top",
    padding: -4,
    radius: 14,
  });
  return steps;
}

export const DESIGNER_TOUR_STEPS: TourStep[] = [
  {
    id: "designer-presets",
    badge: "Gaya Dasar",
    title: "Mulai dari preset butik",
    description:
      "Pilih satu tema preset untuk langsung mengubah nuansa warna, lantai, pencahayaan, dan jendela toko 3D.",
    tip: "Setiap perubahan langsung terlihat secara real-time di kanvas 3D di belakang drawer.",
    selector: '[data-tour="designer-presets"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "designer-branding",
    badge: "Papan Nama",
    title: "Atur nama dan logo toko",
    description:
      "Ubah teks papan nama serta warna huruf, lalu unggah logo agar identitas brand tampil di dinding butik 3D.",
    tip: "Jika belum unggah logo, toko memakai tampilan teks papan nama yang bersih.",
    selector: '[data-tour="designer-branding"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "designer-palette",
    badge: "Material & Suasana",
    title: "Sesuaikan warna, lantai, dan cahaya",
    description:
      "Padukan warna dominan dinding, material lantai, jenis lampu gantung, dan panorama luar jendela sesuai karakter toko.",
    tip: "Uji juga mode Pagi dan Malam setelah menyimpan desain.",
    selector: '[data-tour="designer-palette"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "designer-actions",
    badge: "Simpan",
    title: "Terapkan atau reset ke bawaan",
    description:
      "Klik Simpan desain untuk menyimpan tampilan ke akun toko, atau pilih Bawaan bila ingin kembali ke pengaturan awal.",
    tip: "Desain tersimpan otomatis setiap kali pengunjung masuk ke tokomu.",
    selector: '[data-tour="designer-actions"]',
    placement: "top",
    padding: -4,
    radius: 12,
  },
];

export const STUDIO_TOUR_STEPS: TourStep[] = [
  {
    id: "studio-upload",
    badge: "Ekstraksi 3D",
    title: "Unggah foto pakaian",
    description:
      "Pilih foto pakaian berlatar bersih. Sistem otomatis mengekstrak warna dominan dan motif kain ke model 3D.",
    tip: "Kamu bisa memilih mode ekstraksi Otomatis, Pola kain, atau Warna saja.",
    selector: '[data-tour="studio-upload"]',
    placement: "bottom",
    padding: 8,
    radius: 12,
  },
  {
    id: "studio-details",
    badge: "Detail Katalog",
    title: "Lengkapi info, harga, dan stok",
    description:
      "Isi nama produk, kategori rak 3D (atasan, bawahan, sepatu, outer), harga jual, diskon, stok, dan daftar ukuran.",
    tip: "Pisahkan ukuran dengan tanda koma, misalnya S, M, L, XL.",
    selector: '[data-tour="studio-details"]',
    placement: "right",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "studio-preview",
    badge: "Pratinjau 3D",
    title: "Cek hasil 3D lalu pajang",
    description:
      "Putar pratinjau pakaian 3D untuk memastikan warna dan motif sudah pas, lalu klik Pajang di toko virtual.",
    tip: "Produk baru langsung muncul di rak butik 3D setelah tersimpan.",
    selector: '[data-tour="studio-preview"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
];

export function buildCreateStoreTourSteps({ editing }: { editing: boolean }): TourStep[] {
  return [
    {
      id: "store-form-identity",
      badge: editing ? "Profil Toko" : "Identitas Toko",
      title: editing ? "Perbarui nama dan foto toko" : "Lengkapi nama dan foto fasad",
      description: editing
        ? "Ubah foto etalase atau nama toko agar pengunjung mudah mengenali tokomu di peta spasial."
        : "Unggah foto etalase, pilih warna pin fasad di peta, lalu isi nama toko fashion lokalmu.",
      tip: "Gunakan foto terang dengan rasio 16:9 supaya terlihat rapi di popup peta.",
      selector: '[data-tour="store-form-identity"]',
      placement: "left",
      padding: 8,
      radius: 12,
      scrollIntoView: true,
    },
    {
      id: "store-form-location",
      badge: "Lokasi Spasial",
      title: "Tentukan titik alamat di peta",
      description:
        "Cari nama jalan, gunakan tombol GPS, atau klik dan geser pin di mini-map sampai lokasi butik fisikmu tepat.",
      tip: "Koordinat akurat memudahkan pembeli sekitar menemukan tokomu.",
      selector: '[data-tour="store-form-location"]',
      placement: "left",
      padding: 8,
      radius: 12,
      scrollIntoView: true,
    },
    {
      id: "store-form-submit",
      badge: "Simpan",
      title: editing ? "Simpan perubahan profil" : "Terbitkan toko ke peta",
      description: editing
        ? "Klik Simpan perubahan untuk memperbarui profil dan titik lokasi tokomu."
        : "Klik Simpan toko agar pin butikmu langsung aktif di Peta Spasial dan siap diisi produk.",
      tip: "Setelah tersimpan, kamu bisa langsung membuka Toko 3D untuk menata koleksi.",
      selector: '[data-tour="store-form-submit"]',
      placement: "top",
      padding: -4,
      radius: 12,
    },
  ];
}

export const CASHIER_TOUR_STEPS: TourStep[] = [
  {
    id: "cashier-summary",
    badge: "Ringkasan",
    title: "Periksa daftar belanja dan total",
    description:
      "Cek ulang nama barang, warna, ukuran, jumlah, serta total harga akhir yang sudah menghitung diskon toko.",
    tip: "Tutup kasir sebentar jika masih ingin menambah atau mengurangi barang di keranjang.",
    selector: '[data-tour="cashier-summary"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "cashier-contact",
    badge: "Data Ambil",
    title: "Isi nama dan nomor WhatsApp",
    description:
      "Masukkan nama penerima dan nomor WhatsApp aktif agar voucher pengambilan dan status pesanan tercatat rapi.",
    tip: "Data penerima tersimpan di perangkatmu untuk checkout berikutnya.",
    selector: '[data-tour="cashier-contact"]',
    placement: "left",
    padding: 8,
    radius: 12,
    scrollIntoView: true,
  },
  {
    id: "cashier-pay",
    badge: "Pembayaran",
    title: "Bayar dan dapatkan voucher QR",
    description:
      "Klik Bayar sekarang untuk memilih QRIS, VA bank, atau e-wallet via Midtrans dan langsung menerima voucher tukar.",
    tip: "Tunjukkan QR voucher di meja kasir butik saat mengambil barang.",
    selector: '[data-tour="cashier-pay"]',
    placement: "top",
    padding: -4,
    radius: 12,
  },
];
