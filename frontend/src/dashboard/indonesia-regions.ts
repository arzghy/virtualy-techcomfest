import { searchPlaces } from "./geocode";
import type { LngLat } from "./spatial";

export interface IndonesiaRegion {
  id: string;
  /** Nama tampilan, misalnya "Kota Bogor" atau "Kab. Bandung". */
  name: string;
  /** Nama resmi lengkap untuk geocoding, misalnya "Kabupaten Bandung". */
  fullName: string;
  /** Nama inti tanpa prefiks Kota/Kab., misalnya "Bogor" atau "Bandung". */
  bareName: string;
  type: "Kota" | "Kabupaten";
  province: string;
  /** Teks lowercase untuk pencarian cepat. */
  searchText: string;
}

/**
 * Seluruh 514 kabupaten & kota di 38 provinsi Indonesia (Kemendagri).
 * Format per provinsi: [namaProvinsi, daftarKabupatenKota].
 */
const RAW_REGIONS: ReadonlyArray<readonly [string, readonly string[]]> = [
  [
    "Aceh",
    [
      "Kab. Aceh Barat", "Kab. Aceh Barat Daya", "Kab. Aceh Besar", "Kab. Aceh Jaya",
      "Kab. Aceh Selatan", "Kab. Aceh Singkil", "Kab. Aceh Tamiang", "Kab. Aceh Tengah",
      "Kab. Aceh Tenggara", "Kab. Aceh Timur", "Kab. Aceh Utara", "Kab. Bener Meriah",
      "Kab. Bireuen", "Kab. Gayo Lues", "Kab. Nagan Raya", "Kab. Pidie",
      "Kab. Pidie Jaya", "Kab. Simeulue", "Kota Banda Aceh", "Kota Langsa",
      "Kota Lhokseumawe", "Kota Sabang", "Kota Subulussalam",
    ],
  ],
  [
    "Sumatera Utara",
    [
      "Kab. Asahan", "Kab. Batu Bara", "Kab. Dairi", "Kab. Deli Serdang",
      "Kab. Humbang Hasundutan", "Kab. Karo", "Kab. Labuhanbatu", "Kab. Labuhanbatu Selatan",
      "Kab. Labuhanbatu Utara", "Kab. Langkat", "Kab. Mandailing Natal", "Kab. Nias",
      "Kab. Nias Barat", "Kab. Nias Selatan", "Kab. Nias Utara", "Kab. Padang Lawas",
      "Kab. Padang Lawas Utara", "Kab. Pakpak Bharat", "Kab. Samosir", "Kab. Serdang Bedagai",
      "Kab. Simalungun", "Kab. Tapanuli Selatan", "Kab. Tapanuli Tengah", "Kab. Tapanuli Utara",
      "Kab. Toba", "Kota Binjai", "Kota Gunungsitoli", "Kota Medan",
      "Kota Padangsidimpuan", "Kota Pematangsiantar", "Kota Sibolga", "Kota Tanjungbalai",
      "Kota Tebing Tinggi",
    ],
  ],
  [
    "Sumatera Barat",
    [
      "Kab. Agam", "Kab. Dharmasraya", "Kab. Kepulauan Mentawai", "Kab. Lima Puluh Kota",
      "Kab. Padang Pariaman", "Kab. Pasaman", "Kab. Pasaman Barat", "Kab. Pesisir Selatan",
      "Kab. Sijunjung", "Kab. Solok", "Kab. Solok Selatan", "Kab. Tanah Datar",
      "Kota Bukittinggi", "Kota Padang", "Kota Padang Panjang", "Kota Pariaman",
      "Kota Payakumbuh", "Kota Sawahlunto", "Kota Solok",
    ],
  ],
  [
    "Riau",
    [
      "Kab. Bengkalis", "Kab. Indragiri Hilir", "Kab. Indragiri Hulu", "Kab. Kampar",
      "Kab. Kepulauan Meranti", "Kab. Kuantan Singingi", "Kab. Pelalawan", "Kab. Rokan Hilir",
      "Kab. Rokan Hulu", "Kab. Siak", "Kota Dumai", "Kota Pekanbaru",
    ],
  ],
  [
    "Kepulauan Riau",
    [
      "Kab. Bintan", "Kab. Karimun", "Kab. Kepulauan Anambas", "Kab. Lingga",
      "Kab. Natuna", "Kota Batam", "Kota Tanjungpinang",
    ],
  ],
  [
    "Jambi",
    [
      "Kab. Batanghari", "Kab. Bungo", "Kab. Kerinci", "Kab. Merangin",
      "Kab. Muaro Jambi", "Kab. Sarolangun", "Kab. Tanjung Jabung Barat", "Kab. Tanjung Jabung Timur",
      "Kab. Tebo", "Kota Jambi", "Kota Sungai Penuh",
    ],
  ],
  [
    "Sumatera Selatan",
    [
      "Kab. Banyuasin", "Kab. Empat Lawang", "Kab. Lahat", "Kab. Muara Enim",
      "Kab. Musi Banyuasin", "Kab. Musi Rawas", "Kab. Musi Rawas Utara", "Kab. Ogan Ilir",
      "Kab. Ogan Komering Ilir", "Kab. Ogan Komering Ulu", "Kab. Ogan Komering Ulu Selatan",
      "Kab. Ogan Komering Ulu Timur", "Kab. Penukal Abab Lematang Ilir",
      "Kota Lubuklinggau", "Kota Pagar Alam", "Kota Palembang", "Kota Prabumulih",
    ],
  ],
  [
    "Kepulauan Bangka Belitung",
    [
      "Kab. Bangka", "Kab. Bangka Barat", "Kab. Bangka Selatan", "Kab. Bangka Tengah",
      "Kab. Belitung", "Kab. Belitung Timur", "Kota Pangkalpinang",
    ],
  ],
  [
    "Bengkulu",
    [
      "Kab. Bengkulu Selatan", "Kab. Bengkulu Tengah", "Kab. Bengkulu Utara", "Kab. Kaur",
      "Kab. Kepahiang", "Kab. Lebong", "Kab. Mukomuko", "Kab. Rejang Lebong",
      "Kab. Seluma", "Kota Bengkulu",
    ],
  ],
  [
    "Lampung",
    [
      "Kab. Lampung Barat", "Kab. Lampung Selatan", "Kab. Lampung Tengah", "Kab. Lampung Timur",
      "Kab. Lampung Utara", "Kab. Mesuji", "Kab. Pesawaran", "Kab. Pesisir Barat",
      "Kab. Pringsewu", "Kab. Tanggamus", "Kab. Tulang Bawang", "Kab. Tulang Bawang Barat",
      "Kab. Way Kanan", "Kota Bandar Lampung", "Kota Metro",
    ],
  ],
  [
    "DKI Jakarta",
    [
      "Kab. Kepulauan Seribu", "Kota Jakarta Barat", "Kota Jakarta Pusat",
      "Kota Jakarta Selatan", "Kota Jakarta Timur", "Kota Jakarta Utara",
    ],
  ],
  [
    "Banten",
    [
      "Kab. Lebak", "Kab. Pandeglang", "Kab. Serang", "Kab. Tangerang",
      "Kota Cilegon", "Kota Serang", "Kota Tangerang", "Kota Tangerang Selatan",
    ],
  ],
  [
    "Jawa Barat",
    [
      "Kab. Bandung", "Kab. Bandung Barat", "Kab. Bekasi", "Kab. Bogor",
      "Kab. Ciamis", "Kab. Cianjur", "Kab. Cirebon", "Kab. Garut",
      "Kab. Indramayu", "Kab. Karawang", "Kab. Kuningan", "Kab. Majalengka",
      "Kab. Pangandaran", "Kab. Purwakarta", "Kab. Subang", "Kab. Sukabumi",
      "Kab. Sumedang", "Kab. Tasikmalaya", "Kota Bandung", "Kota Banjar",
      "Kota Bekasi", "Kota Bogor", "Kota Cimahi", "Kota Cirebon",
      "Kota Depok", "Kota Sukabumi", "Kota Tasikmalaya",
    ],
  ],
  [
    "Jawa Tengah",
    [
      "Kab. Banjarnegara", "Kab. Banyumas", "Kab. Batang", "Kab. Blora",
      "Kab. Boyolali", "Kab. Brebes", "Kab. Cilacap", "Kab. Demak",
      "Kab. Grobogan", "Kab. Jepara", "Kab. Karanganyar", "Kab. Kebumen",
      "Kab. Kendal", "Kab. Klaten", "Kab. Kudus", "Kab. Magelang",
      "Kab. Pati", "Kab. Pekalongan", "Kab. Pemalang", "Kab. Purbalingga",
      "Kab. Purworejo", "Kab. Rembang", "Kab. Semarang", "Kab. Sragen",
      "Kab. Sukoharjo", "Kab. Tegal", "Kab. Temanggung", "Kab. Wonogiri",
      "Kab. Wonosobo", "Kota Magelang", "Kota Pekalongan", "Kota Salatiga",
      "Kota Semarang", "Kota Surakarta", "Kota Tegal",
    ],
  ],
  [
    "DI Yogyakarta",
    ["Kab. Bantul", "Kab. Gunungkidul", "Kab. Kulon Progo", "Kab. Sleman", "Kota Yogyakarta"],
  ],
  [
    "Jawa Timur",
    [
      "Kab. Bangkalan", "Kab. Banyuwangi", "Kab. Blitar", "Kab. Bojonegoro",
      "Kab. Bondowoso", "Kab. Gresik", "Kab. Jember", "Kab. Jombang",
      "Kab. Kediri", "Kab. Lamongan", "Kab. Lumajang", "Kab. Madiun",
      "Kab. Magetan", "Kab. Malang", "Kab. Mojokerto", "Kab. Nganjuk",
      "Kab. Ngawi", "Kab. Pacitan", "Kab. Pamekasan", "Kab. Pasuruan",
      "Kab. Ponorogo", "Kab. Probolinggo", "Kab. Sampang", "Kab. Sidoarjo",
      "Kab. Situbondo", "Kab. Sumenep", "Kab. Trenggalek", "Kab. Tuban",
      "Kab. Tulungagung", "Kota Batu", "Kota Blitar", "Kota Kediri",
      "Kota Madiun", "Kota Malang", "Kota Mojokerto", "Kota Pasuruan",
      "Kota Probolinggo", "Kota Surabaya",
    ],
  ],
  [
    "Bali",
    [
      "Kab. Badung", "Kab. Bangli", "Kab. Buleleng", "Kab. Gianyar",
      "Kab. Jembrana", "Kab. Karangasem", "Kab. Klungkung", "Kab. Tabanan",
      "Kota Denpasar",
    ],
  ],
  [
    "Nusa Tenggara Barat",
    [
      "Kab. Bima", "Kab. Dompu", "Kab. Lombok Barat", "Kab. Lombok Tengah",
      "Kab. Lombok Timur", "Kab. Lombok Utara", "Kab. Sumbawa", "Kab. Sumbawa Barat",
      "Kota Bima", "Kota Mataram",
    ],
  ],
  [
    "Nusa Tenggara Timur",
    [
      "Kab. Alor", "Kab. Belu", "Kab. Ende", "Kab. Flores Timur",
      "Kab. Kupang", "Kab. Lembata", "Kab. Malaka", "Kab. Manggarai",
      "Kab. Manggarai Barat", "Kab. Manggarai Timur", "Kab. Nagekeo", "Kab. Ngada",
      "Kab. Rote Ndao", "Kab. Sabu Raijua", "Kab. Sikka", "Kab. Sumba Barat",
      "Kab. Sumba Barat Daya", "Kab. Sumba Tengah", "Kab. Sumba Timur",
      "Kab. Timor Tengah Selatan", "Kab. Timor Tengah Utara", "Kota Kupang",
    ],
  ],
  [
    "Kalimantan Barat",
    [
      "Kab. Bengkayang", "Kab. Kapuas Hulu", "Kab. Kayong Utara", "Kab. Ketapang",
      "Kab. Kubu Raya", "Kab. Landak", "Kab. Melawi", "Kab. Mempawah",
      "Kab. Sambas", "Kab. Sanggau", "Kab. Sekadau", "Kab. Sintang",
      "Kota Pontianak", "Kota Singkawang",
    ],
  ],
  [
    "Kalimantan Tengah",
    [
      "Kab. Barito Selatan", "Kab. Barito Timur", "Kab. Barito Utara", "Kab. Gunung Mas",
      "Kab. Kapuas", "Kab. Katingan", "Kab. Kotawaringin Barat", "Kab. Kotawaringin Timur",
      "Kab. Lamandau", "Kab. Murung Raya", "Kab. Pulang Pisau", "Kab. Seruyan",
      "Kab. Sukamara", "Kota Palangka Raya",
    ],
  ],
  [
    "Kalimantan Selatan",
    [
      "Kab. Balangan", "Kab. Banjar", "Kab. Barito Kuala", "Kab. Hulu Sungai Selatan",
      "Kab. Hulu Sungai Tengah", "Kab. Hulu Sungai Utara", "Kab. Kotabaru", "Kab. Tabalong",
      "Kab. Tanah Bumbu", "Kab. Tanah Laut", "Kab. Tapin", "Kota Banjarbaru",
      "Kota Banjarmasin",
    ],
  ],
  [
    "Kalimantan Timur",
    [
      "Kab. Berau", "Kab. Kutai Barat", "Kab. Kutai Kartanegara", "Kab. Kutai Timur",
      "Kab. Mahakam Ulu", "Kab. Paser", "Kab. Penajam Paser Utara", "Kota Balikpapan",
      "Kota Bontang", "Kota Samarinda",
    ],
  ],
  [
    "Kalimantan Utara",
    ["Kab. Bulungan", "Kab. Malinau", "Kab. Nunukan", "Kab. Tana Tidung", "Kota Tarakan"],
  ],
  [
    "Sulawesi Utara",
    [
      "Kab. Bolaang Mongondow", "Kab. Bolaang Mongondow Selatan", "Kab. Bolaang Mongondow Timur",
      "Kab. Bolaang Mongondow Utara", "Kab. Kepulauan Sangihe", "Kab. Kepulauan Siau Tagulandang Biaro",
      "Kab. Kepulauan Talaud", "Kab. Minahasa", "Kab. Minahasa Selatan", "Kab. Minahasa Tenggara",
      "Kab. Minahasa Utara", "Kota Bitung", "Kota Kotamobagu", "Kota Manado", "Kota Tomohon",
    ],
  ],
  [
    "Gorontalo",
    [
      "Kab. Boalemo", "Kab. Bone Bolango", "Kab. Gorontalo", "Kab. Gorontalo Utara",
      "Kab. Pohuwato", "Kota Gorontalo",
    ],
  ],
  [
    "Sulawesi Tengah",
    [
      "Kab. Banggai", "Kab. Banggai Kepulauan", "Kab. Banggai Laut", "Kab. Buol",
      "Kab. Donggala", "Kab. Morowali", "Kab. Morowali Utara", "Kab. Parigi Moutong",
      "Kab. Poso", "Kab. Sigi", "Kab. Tojo Una-Una", "Kab. Tolitoli", "Kota Palu",
    ],
  ],
  [
    "Sulawesi Barat",
    ["Kab. Majene", "Kab. Mamasa", "Kab. Mamuju", "Kab. Mamuju Tengah", "Kab. Pasangkayu", "Kab. Polewali Mandar"],
  ],
  [
    "Sulawesi Selatan",
    [
      "Kab. Bantaeng", "Kab. Barru", "Kab. Bone", "Kab. Bulukumba",
      "Kab. Enrekang", "Kab. Gowa", "Kab. Jeneponto", "Kab. Kepulauan Selayar",
      "Kab. Luwu", "Kab. Luwu Timur", "Kab. Luwu Utara", "Kab. Maros",
      "Kab. Pangkajene dan Kepulauan", "Kab. Pinrang", "Kab. Sidenreng Rappang", "Kab. Sinjai",
      "Kab. Soppeng", "Kab. Takalar", "Kab. Tana Toraja", "Kab. Toraja Utara",
      "Kab. Wajo", "Kota Makassar", "Kota Palopo", "Kota Parepare",
    ],
  ],
  [
    "Sulawesi Tenggara",
    [
      "Kab. Bombana", "Kab. Buton", "Kab. Buton Selatan", "Kab. Buton Tengah",
      "Kab. Buton Utara", "Kab. Kolaka", "Kab. Kolaka Timur", "Kab. Kolaka Utara",
      "Kab. Konawe", "Kab. Konawe Kepulauan", "Kab. Konawe Selatan", "Kab. Konawe Utara",
      "Kab. Muna", "Kab. Muna Barat", "Kab. Wakatobi", "Kota Baubau", "Kota Kendari",
    ],
  ],
  [
    "Maluku",
    [
      "Kab. Buru", "Kab. Buru Selatan", "Kab. Kepulauan Aru", "Kab. Kepulauan Tanimbar",
      "Kab. Maluku Barat Daya", "Kab. Maluku Tengah", "Kab. Maluku Tenggara",
      "Kab. Seram Bagian Barat", "Kab. Seram Bagian Timur", "Kota Ambon", "Kota Tual",
    ],
  ],
  [
    "Maluku Utara",
    [
      "Kab. Halmahera Barat", "Kab. Halmahera Selatan", "Kab. Halmahera Tengah",
      "Kab. Halmahera Timur", "Kab. Halmahera Utara", "Kab. Kepulauan Sula",
      "Kab. Pulau Morotai", "Kab. Pulau Taliabu", "Kota Ternate", "Kota Tidore Kepulauan",
    ],
  ],
  [
    "Papua",
    [
      "Kab. Biak Numfor", "Kab. Jayapura", "Kab. Keerom", "Kab. Kepulauan Yapen",
      "Kab. Mamberamo Raya", "Kab. Sarmi", "Kab. Supiori", "Kab. Waropen", "Kota Jayapura",
    ],
  ],
  [
    "Papua Barat",
    [
      "Kab. Fakfak", "Kab. Kaimana", "Kab. Manokwari", "Kab. Manokwari Selatan",
      "Kab. Pegunungan Arfak", "Kab. Teluk Bintuni", "Kab. Teluk Wondama",
    ],
  ],
  [
    "Papua Barat Daya",
    ["Kab. Maybrat", "Kab. Raja Ampat", "Kab. Sorong", "Kab. Sorong Selatan", "Kab. Tambrauw", "Kota Sorong"],
  ],
  [
    "Papua Selatan",
    ["Kab. Asmat", "Kab. Boven Digoel", "Kab. Mappi", "Kab. Merauke"],
  ],
  [
    "Papua Tengah",
    [
      "Kab. Deiyai", "Kab. Dogiyai", "Kab. Intan Jaya", "Kab. Mimika",
      "Kab. Nabire", "Kab. Paniai", "Kab. Puncak", "Kab. Puncak Jaya",
    ],
  ],
  [
    "Papua Pegunungan",
    [
      "Kab. Jayawijaya", "Kab. Lanny Jaya", "Kab. Mamberamo Tengah", "Kab. Nduga",
      "Kab. Pegunungan Bintang", "Kab. Tolikara", "Kab. Yalimo", "Kab. Yahukimo",
    ],
  ],
];

function slugify(value: string): string {
  return value
    .toLocaleLowerCase("id-ID")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const INDONESIA_REGIONS: readonly IndonesiaRegion[] = RAW_REGIONS.flatMap(([province, names]) =>
  names.map((name): IndonesiaRegion => {
    const isKota = name.startsWith("Kota ");
    const bareName = isKota ? name.slice(5) : name.slice(5);
    const fullName = isKota ? name : `Kabupaten ${bareName}`;
    return {
      id: `${slugify(province)}__${slugify(name)}`,
      name,
      fullName,
      bareName,
      type: isKota ? "Kota" : "Kabupaten",
      province,
      searchText: `${name} ${fullName} ${bareName} ${province}`.toLocaleLowerCase("id-ID"),
    };
  }),
).sort((a, b) => a.name.localeCompare(b.name, "id-ID"));

export const REGION_BY_ID: ReadonlyMap<string, IndonesiaRegion> = new Map(
  INDONESIA_REGIONS.map((region) => [region.id, region]),
);

/** Koordinat cepat untuk kota besar & ibu kota provinsi agar flyTo langsung instan. */
const KNOWN_REGION_COORDS: Readonly<Record<string, LngLat>> = {
  "Kota Banda Aceh": { lat: 5.5483, lng: 95.3238 },
  "Kota Medan": { lat: 3.5952, lng: 98.6722 },
  "Kota Padang": { lat: -0.9471, lng: 100.4172 },
  "Kota Pekanbaru": { lat: 0.5071, lng: 101.4478 },
  "Kota Batam": { lat: 1.0456, lng: 104.0305 },
  "Kota Tanjungpinang": { lat: 0.9186, lng: 104.4557 },
  "Kota Jambi": { lat: -1.6101, lng: 103.6131 },
  "Kota Palembang": { lat: -2.9761, lng: 104.7754 },
  "Kota Pangkalpinang": { lat: -2.1316, lng: 106.1169 },
  "Kota Bengkulu": { lat: -3.7928, lng: 102.2608 },
  "Kota Bandar Lampung": { lat: -5.4292, lng: 105.261 },
  "Kota Jakarta Pusat": { lat: -6.1862, lng: 106.834 },
  "Kota Jakarta Selatan": { lat: -6.2615, lng: 106.8106 },
  "Kota Jakarta Barat": { lat: -6.1674, lng: 106.7637 },
  "Kota Jakarta Timur": { lat: -6.225, lng: 106.9004 },
  "Kota Jakarta Utara": { lat: -6.1384, lng: 106.8639 },
  "Kab. Kepulauan Seribu": { lat: -5.6122, lng: 106.617 },
  "Kota Serang": { lat: -6.12, lng: 106.1503 },
  "Kota Tangerang": { lat: -6.1783, lng: 106.6319 },
  "Kota Tangerang Selatan": { lat: -6.2886, lng: 106.7179 },
  "Kab. Tangerang": { lat: -6.25, lng: 106.5 },
  "Kota Cilegon": { lat: -6.0025, lng: 106.0112 },
  "Kota Bandung": { lat: -6.9175, lng: 107.6191 },
  "Kab. Bandung": { lat: -7.0253, lng: 107.5198 },
  "Kab. Bandung Barat": { lat: -6.8452, lng: 107.5162 },
  "Kota Cimahi": { lat: -6.8722, lng: 107.5425 },
  "Kota Bogor": { lat: -6.5971, lng: 106.806 },
  "Kab. Bogor": { lat: -6.4797, lng: 106.8249 },
  "Kota Depok": { lat: -6.4025, lng: 106.7942 },
  "Kota Bekasi": { lat: -6.2383, lng: 106.9756 },
  "Kab. Bekasi": { lat: -6.2655, lng: 107.1257 },
  "Kota Cirebon": { lat: -6.732, lng: 108.5523 },
  "Kota Sukabumi": { lat: -6.9277, lng: 106.93 },
  "Kota Tasikmalaya": { lat: -7.3506, lng: 108.2172 },
  "Kab. Karawang": { lat: -6.3227, lng: 107.3376 },
  "Kab. Garut": { lat: -7.2279, lng: 107.9087 },
  "Kota Semarang": { lat: -6.9667, lng: 110.4167 },
  "Kota Surakarta": { lat: -7.5755, lng: 110.8243 },
  "Kota Magelang": { lat: -7.4797, lng: 110.2177 },
  "Kota Pekalongan": { lat: -6.8898, lng: 109.6746 },
  "Kota Tegal": { lat: -6.8694, lng: 109.1402 },
  "Kota Salatiga": { lat: -7.3305, lng: 110.5084 },
  "Kota Yogyakarta": { lat: -7.7956, lng: 110.3695 },
  "Kab. Sleman": { lat: -7.716, lng: 110.3556 },
  "Kab. Bantul": { lat: -7.8897, lng: 110.3289 },
  "Kota Surabaya": { lat: -7.2575, lng: 112.7521 },
  "Kab. Sidoarjo": { lat: -7.4478, lng: 112.7183 },
  "Kab. Gresik": { lat: -7.1566, lng: 112.6555 },
  "Kota Malang": { lat: -7.9666, lng: 112.6326 },
  "Kab. Malang": { lat: -8.1335, lng: 112.5726 },
  "Kota Batu": { lat: -7.8671, lng: 112.5239 },
  "Kota Kediri": { lat: -7.848, lng: 112.0178 },
  "Kota Madiun": { lat: -7.6298, lng: 111.5239 },
  "Kab. Banyuwangi": { lat: -8.2192, lng: 114.3691 },
  "Kab. Jember": { lat: -8.1845, lng: 113.6681 },
  "Kota Denpasar": { lat: -8.6705, lng: 115.2126 },
  "Kab. Badung": { lat: -8.5819, lng: 115.1771 },
  "Kab. Gianyar": { lat: -8.5441, lng: 115.3255 },
  "Kota Mataram": { lat: -8.5833, lng: 116.1167 },
  "Kota Kupang": { lat: -10.1772, lng: 123.607 },
  "Kota Pontianak": { lat: -0.0263, lng: 109.3425 },
  "Kota Palangka Raya": { lat: -2.2136, lng: 113.9108 },
  "Kota Banjarmasin": { lat: -3.3186, lng: 114.5944 },
  "Kota Banjarbaru": { lat: -3.4414, lng: 114.8308 },
  "Kota Samarinda": { lat: -0.5022, lng: 117.1536 },
  "Kota Balikpapan": { lat: -1.2379, lng: 116.8529 },
  "Kota Tarakan": { lat: 3.3274, lng: 117.5785 },
  "Kota Manado": { lat: 1.4748, lng: 124.8421 },
  "Kota Gorontalo": { lat: 0.5435, lng: 123.0568 },
  "Kota Palu": { lat: -0.8917, lng: 119.8707 },
  "Kab. Mamuju": { lat: -2.6748, lng: 118.8885 },
  "Kota Makassar": { lat: -5.1477, lng: 119.4327 },
  "Kota Kendari": { lat: -3.9985, lng: 122.5129 },
  "Kota Ambon": { lat: -3.6954, lng: 128.1814 },
  "Kota Ternate": { lat: 0.7893, lng: 127.387 },
  "Kota Jayapura": { lat: -2.5916, lng: 140.669 },
  "Kab. Manokwari": { lat: -0.8615, lng: 134.062 },
  "Kota Sorong": { lat: -0.8762, lng: 131.2558 },
  "Kab. Merauke": { lat: -8.4932, lng: 140.4018 },
  "Kab. Nabire": { lat: -3.3667, lng: 135.4962 },
  "Kab. Jayawijaya": { lat: -4.0933, lng: 138.9481 },
};

const PROVINCE_COORDS: Readonly<Record<string, LngLat>> = {
  Aceh: { lat: 4.6951, lng: 96.7494 },
  "Sumatera Utara": { lat: 2.1154, lng: 99.5451 },
  "Sumatera Barat": { lat: -0.7399, lng: 100.8 },
  Riau: { lat: 0.2933, lng: 101.7068 },
  "Kepulauan Riau": { lat: 0.9186, lng: 104.4557 },
  Jambi: { lat: -1.6101, lng: 103.6131 },
  "Sumatera Selatan": { lat: -3.3194, lng: 103.9144 },
  "Kepulauan Bangka Belitung": { lat: -2.7411, lng: 106.4406 },
  Bengkulu: { lat: -3.5778, lng: 102.3464 },
  Lampung: { lat: -4.5586, lng: 105.4068 },
  "DKI Jakarta": { lat: -6.2088, lng: 106.8456 },
  Banten: { lat: -6.4058, lng: 106.064 },
  "Jawa Barat": { lat: -6.9175, lng: 107.6191 },
  "Jawa Tengah": { lat: -7.151, lng: 110.1403 },
  "DI Yogyakarta": { lat: -7.7956, lng: 110.3695 },
  "Jawa Timur": { lat: -7.5361, lng: 112.2384 },
  Bali: { lat: -8.4095, lng: 115.1889 },
  "Nusa Tenggara Barat": { lat: -8.6529, lng: 117.3616 },
  "Nusa Tenggara Timur": { lat: -8.6574, lng: 121.0794 },
  "Kalimantan Barat": { lat: -0.2788, lng: 111.4753 },
  "Kalimantan Tengah": { lat: -1.6815, lng: 113.3824 },
  "Kalimantan Selatan": { lat: -3.0926, lng: 115.2838 },
  "Kalimantan Timur": { lat: 0.5387, lng: 116.4194 },
  "Kalimantan Utara": { lat: 3.0731, lng: 116.0414 },
  "Sulawesi Utara": { lat: 0.6247, lng: 123.975 },
  Gorontalo: { lat: 0.6999, lng: 122.4467 },
  "Sulawesi Tengah": { lat: -1.43, lng: 121.4456 },
  "Sulawesi Barat": { lat: -2.8441, lng: 119.2321 },
  "Sulawesi Selatan": { lat: -3.6688, lng: 119.9741 },
  "Sulawesi Tenggara": { lat: -4.1449, lng: 122.1746 },
  Maluku: { lat: -3.2385, lng: 130.1453 },
  "Maluku Utara": { lat: 1.5709, lng: 127.8088 },
  Papua: { lat: -2.5916, lng: 140.669 },
  "Papua Barat": { lat: -1.3361, lng: 133.1747 },
  "Papua Barat Daya": { lat: -0.8762, lng: 131.2558 },
  "Papua Selatan": { lat: -7.5, lng: 139.5 },
  "Papua Tengah": { lat: -3.67, lng: 136.5 },
  "Papua Pegunungan": { lat: -4.09, lng: 139.2 },
};

const REGION_COORD_CACHE_KEY = "virtualy:dashboard:region-coords:v1";
const runtimeCoordCache = new Map<string, LngLat>();

function readCachedCoord(regionId: string): LngLat | null {
  const fromMem = runtimeCoordCache.get(regionId);
  if (fromMem) return fromMem;
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(REGION_COORD_CACHE_KEY) ?? "null") as Record<string, LngLat> | null;
    const hit = parsed?.[regionId];
    if (hit && Number.isFinite(hit.lat) && Number.isFinite(hit.lng)) {
      runtimeCoordCache.set(regionId, hit);
      return hit;
    }
  } catch {
    // Abaikan jika penyimpanan lokal diblokir.
  }
  return null;
}

function writeCachedCoord(regionId: string, coord: LngLat): void {
  runtimeCoordCache.set(regionId, coord);
  if (typeof window === "undefined") return;
  try {
    const parsed =
      (JSON.parse(window.localStorage.getItem(REGION_COORD_CACHE_KEY) ?? "null") as Record<string, LngLat> | null) ?? {};
    parsed[regionId] = coord;
    window.localStorage.setItem(REGION_COORD_CACHE_KEY, JSON.stringify(parsed));
  } catch {
    // Abaikan jika kuota localStorage penuh.
  }
}

/**
 * Mengambil koordinat pusat kabupaten/kota untuk flyTo peta:
 * 1) instan bila ada di tabel kota besar / cache,
 * 2) geocode via Mapbox/Nominatim,
 * 3) fallback ke koordinat provinsi agar peta selalu bergerak.
 */
export async function resolveRegionCoordinates(region: IndonesiaRegion, signal?: AbortSignal): Promise<LngLat> {
  const known = KNOWN_REGION_COORDS[region.name];
  if (known) return known;
  const cached = readCachedCoord(region.id);
  if (cached) return cached;

  const queries = [`${region.fullName}, ${region.province}`, `${region.bareName}, ${region.province}`];
  for (const q of queries) {
    const hits = await searchPlaces(q, signal);
    if (signal?.aborted) break;
    if (hits.length > 0 && Number.isFinite(hits[0].lat) && Number.isFinite(hits[0].lng)) {
      const coord = { lat: hits[0].lat, lng: hits[0].lng };
      writeCachedCoord(region.id, coord);
      return coord;
    }
  }
  return PROVINCE_COORDS[region.province] ?? { lat: -2.5489, lng: 118.0149 };
}

function normalizeText(value: string): string {
  return value
    .toLocaleLowerCase("id-ID")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWholePhrase(haystack: string, phrase: string): boolean {
  if (!phrase) return false;
  return ` ${haystack} `.includes(` ${phrase} `);
}

// Urutkan nama terpanjang lebih dulu agar "Bandung Barat" tidak salah cocok ke "Bandung".
const REGIONS_BY_SPECIFICITY: readonly IndonesiaRegion[] = [...INDONESIA_REGIONS].sort((a, b) => {
  if (b.bareName.length !== a.bareName.length) return b.bareName.length - a.bareName.length;
  // Bila nama inti sama (mis. Kota Bogor vs Kab. Bogor), utamakan Kota saat alamat tidak menyebut "Kabupaten".
  if (a.type !== b.type) return a.type === "Kota" ? -1 : 1;
  return a.name.localeCompare(b.name, "id-ID");
});

/** Mendeteksi kabupaten/kota paling cocok dari teks alamat toko. */
export function detectRegionFromAddress(address: string): IndonesiaRegion | null {
  const norm = normalizeText(address);
  if (!norm) return null;

  // 1) Pencocokan eksplisit prefiks ("kota bogor", "kabupaten bogor", "kab bogor").
  for (const region of REGIONS_BY_SPECIFICITY) {
    const bare = normalizeText(region.bareName);
    if (region.type === "Kota" && hasWholePhrase(norm, `kota ${bare}`)) return region;
    if (region.type === "Kabupaten" && (hasWholePhrase(norm, `kabupaten ${bare}`) || hasWholePhrase(norm, `kab ${bare}`))) {
      return region;
    }
  }

  // 2) Pencocokan nama inti + provinsi (disambiguasi nama kembar antarprovinsi, mis. Banjar).
  for (const region of REGIONS_BY_SPECIFICITY) {
    const bare = normalizeText(region.bareName);
    const prov = normalizeText(region.province);
    if (hasWholePhrase(norm, bare) && hasWholePhrase(norm, prov)) return region;
  }

  // 3) Pencocokan nama inti saja (mis. "Bogor Utara, Bogor, Jawa Barat" atau alamat singkat).
  for (const region of REGIONS_BY_SPECIFICITY) {
    const bare = normalizeText(region.bareName);
    if (hasWholePhrase(norm, bare)) return region;
  }

  return null;
}

/** Label kabupaten/kota untuk pengurutan A-Z / Z-A di daftar "Toko di peta". */
export function storeCitySortKey(address: string): string {
  const matched = detectRegionFromAddress(address);
  if (matched) return matched.name;
  const parts = address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2] : address.trim();
}

/** Memeriksa apakah sebuah toko berada di kabupaten/kota yang dipilih pada filter. */
export function storeMatchesRegion(address: string, region: IndonesiaRegion): boolean {
  const norm = normalizeText(address);
  if (!norm) return false;
  const bare = normalizeText(region.bareName);

  // Bila alamat secara eksplisit menyebut prefiks berlawanan ("kabupaten bogor" vs "kota bogor"), hormati.
  const explicitKab = hasWholePhrase(norm, `kabupaten ${bare}`) || hasWholePhrase(norm, `kab ${bare}`);
  const explicitKota = hasWholePhrase(norm, `kota ${bare}`);
  if (region.type === "Kota" && explicitKab && !explicitKota) return false;
  if (region.type === "Kabupaten" && explicitKota && !explicitKab) return false;

  if (region.type === "Kota" && explicitKota) return true;
  if (region.type === "Kabupaten" && explicitKab) return true;

  // Cocokkan hasil deteksi langsung atau nama inti + pengecekan provinsi bila provinsi disebut.
  const detected = detectRegionFromAddress(address);
  if (detected?.id === region.id) return true;

  if (!hasWholePhrase(norm, bare)) return false;
  const prov = normalizeText(region.province);
  if (hasWholePhrase(norm, prov)) return true;

  // Jika alamat menyebut nama provinsi lain yang berbeda, jangan cocokkan.
  for (const [otherProvince] of RAW_REGIONS) {
    const otherNorm = normalizeText(otherProvince);
    if (otherNorm !== prov && hasWholePhrase(norm, otherNorm)) return false;
  }
  return true;
}
