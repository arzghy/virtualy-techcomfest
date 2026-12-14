// Respons, sapaan, dan preset percakapan demo lokal untuk Virty di halaman utama.
import type { VirtyPose } from "./VirtyGreeting";

export const VIRTY_GREETING_LINES = [
  "Hai! Siap keliling butik hari ini?",
  "Syal Royal Blue ini favoritku.",
  "Coba lihat detail rak 3D di bawah, deh!",
  "Senang ketemu kamu di Virtualy!",
] as const;

export const VIRTY_STORY_TABS: ReadonlyArray<{
  id: string;
  label: string;
  pose: VirtyPose;
  note: string;
}> = [
  {
    id: "karakter",
    label: "Karakter",
    pose: "smile",
    note: "Selalu penasaran dengan jahitan, warna kain, dan identitas tiap brand lokal.",
  },
  {
    id: "syal",
    label: "Syal Biru",
    pose: "excited",
    note: "Terinspirasi dari benang katun pengrajin Nusantara dalam balutan Royal Blue Virtualy.",
  },
  {
    id: "sapaan",
    label: "Sapaan",
    pose: "laugh",
    note: "Membawa kehangatan penjaga butik yang ramah setiap kali kamu membuka halaman.",
  },
];

export const VIRTY_CHAT_PRESETS = [
  {
    id: "jaket",
    chip: "Jaket biru",
    userPrompt: "Cari jaket biru dari toko sekitar.",
    assistantIntro: "Aku menemukan koleksi ini.",
    productTitle: "Jaket denim biru",
    storeMeta: "Atelier Loka · Bandung",
    stockNote: "Tersedia untuk dicoba",
    imageSrc: "/images/landing/catalog-navy.webp",
  },
  {
    id: "kemeja",
    chip: "Kemeja ukuran M",
    userPrompt: "Cari kemeja santai ukuran M di Cihapit.",
    assistantIntro: "Ada koleksi yang cocok di sekitarmu.",
    productTitle: "Kemeja santai katun",
    storeMeta: "Ruang Kain · Bandung",
    stockNote: "Ukuran S, M, L tersedia",
    imageSrc: "/images/landing/catalog-royal.webp",
  },
  {
    id: "rok",
    chip: "Rok harian",
    userPrompt: "Rekomendasi rok lipit warna biru laut.",
    assistantIntro: "Berikut pilihan siap ambil di toko.",
    productTitle: "Rok harian lipit",
    storeMeta: "Sora Studio · Dago",
    stockNote: "Bisa dicoba di Fitting AR",
    imageSrc: "/images/landing/catalog-sand.webp",
  },
] as const;

export async function getDemoReply(question: string): Promise<string> {
  if (/voucher|ambil|bayar|pesan/i.test(question))
    return "Setelah pembayaran berhasil, buka voucher di halaman Pesanan. Tunjukkan kode itu kepada pemilik butik saat mengambil barang.";
  if (/coba|ukuran|fitting/i.test(question))
    return "Masuk ke butik virtual dan buka bilik fitting. Pilih pakaian yang ingin kamu coba, lalu aktifkan kamera untuk melihat tampilannya.";
  if (/toko|butik|dekat|lokasi/i.test(question))
    return "Buka peta di dashboard, pilih pin butik, lalu tekan Kunjungi Toko untuk melihat koleksinya.";
  if (/jaket|gaya|baju|biru/i.test(question))
    return "Untuk gaya akhir pekan, coba padukan jaket biru dengan kaus putih dan celana berpotongan lurus. Kamu bisa mencoba padanannya di bilik fitting.";
  return "Di demo ini aku bisa menjelaskan cara mencari butik, mencoba pakaian, dan mengambil pesanan. Mau mulai dari mana?";
}
