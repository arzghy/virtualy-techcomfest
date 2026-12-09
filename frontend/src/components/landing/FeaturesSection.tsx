"use client";

import Link from "next/link";
import { useState } from "react";

type FeatureId = "boutique" | "map" | "fitting" | "virty";

type FeatureItem = {
  id: FeatureId;
  title: string;
  summary: string;
  detail: string;
};

const features: FeatureItem[] = [
  {
    id: "boutique",
    title: "Butik Virtual 3D",
    summary: "Foto produk biasa berubah menjadi pajangan 3D siap jelajah.",
    detail:
      "Pemilik toko cukup mengunggah foto pakaian. Warna dan motif kain otomatis terpasang ke 10 model busana 3D lalu terpajang rapi di ruang butik, lengkap dengan suasana pagi dan malam.",
  },
  {
    id: "map",
    title: "Peta Spasial Toko",
    summary: "Temukan butik lokal terdekat sebelum berkunjung langsung.",
    detail:
      "Jelajahi lokasi nyata toko fesyen UMKM di peta interaktif, baca ulasan pembeli, lihat koleksi yang tersedia, lalu masuk ke toko 3D-nya atau ikuti rute menuju lokasi fisik.",
  },
  {
    id: "fitting",
    title: "Fitting Room AR",
    summary: "Coba padu padan pakaian langsung lewat kamera browser.",
    detail:
      "Pasangkan atasan, bawahan, hingga sepatu secara real-time di kamera perangkatmu untuk memastikan gaya dan ukuran sudah cocok. Proses berjalan lokal di browser tanpa mengirim video ke server.",
  },
  {
    id: "virty",
    title: "Asisten Virty & Voucher Toko",
    summary: "Cari produk, kelola stok, bayar otomatis, tukar di toko.",
    detail:
      "Tanya Virty lewat ketikan atau suara untuk mencari koleksi terdekat maupun memperbarui stok bagi pemilik toko. Setelah membayar lewat Midtrans, voucher QR langsung siap ditukarkan di butik fisik.",
  },
];

const garmentSwatches = [
  { name: "Royal Blue", hex: "#4169E1", category: "Kemeja Lengan Panjang", price: "Rp 189.000", rack: "Rak 04" },
  { name: "Deep Navy", hex: "#1D3557", category: "Jaket Denim", price: "Rp 279.000", rack: "Rak 05" },
  { name: "Sky Blue", hex: "#8FCDF3", category: "Kaos Katun", price: "Rp 115.000", rack: "Rak 01" },
  { name: "Ice Mist", hex: "#CFEFF2", category: "Rok Plisket", price: "Rp 165.000", rack: "Rak 07" },
];

const mapStores = [
  {
    id: "braga",
    name: "Atelier Braga",
    city: "Bandung",
    distance: "1,2 km",
    rating: "4,9",
    reviews: 42,
    highlight: "Kemeja linen & outerwear lokal",
    x: 28,
    y: 38,
  },
  {
    id: "kemang",
    name: "Ruang Kain Kemang",
    city: "Jakarta Selatan",
    distance: "2,6 km",
    rating: "4,8",
    reviews: 68,
    highlight: "Batik kontemporer & rok panjang",
    x: 64,
    y: 30,
  },
  {
    id: "prawiro",
    name: "Sora Studio",
    city: "Yogyakarta",
    distance: "3,4 km",
    rating: "4,9",
    reviews: 31,
    highlight: "Kaos grafis, chino & sneakers",
    x: 52,
    y: 68,
  },
];

const virtyDemos = [
  {
    prompt: "Cari kemeja biru di bawah Rp 200.000 yang stoknya ready",
    action: "Mencari katalog produk aktif",
    result: "Ditemukan 4 kemeja biru siap beli mulai Rp 145.000 di Atelier Braga dan Ruang Kain Kemang.",
    badge: "Pembeli",
  },
  {
    prompt: "Tambahkan jaket denim navy harga Rp 279.000 stok 15",
    action: "Menyimpan produk & memperbarui Rak 05",
    result: "Jaket Denim Navy berhasil ditambahkan ke tokomu dan langsung tampil di ruang butik 3D.",
    badge: "Pemilik Toko",
  },
  {
    prompt: "Tunjukkan toko sepatu dengan rating tertinggi di sekitar sini",
    action: "Memfilter toko pada peta spasial",
    result: "Sora Studio (rating 4,9, jarak 3,4 km) punya 6 koleksi sneakers yang bisa dicoba di Fitting Room AR.",
    badge: "Peta Spasial",
  },
];

function ArrowUpRight() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4.5 11.5l7-7M5.5 4.5h6v6" />
    </svg>
  );
}

function BoutiqueStage({ dark }: { dark: boolean }) {
  const [swatchIdx, setSwatchIdx] = useState(0);
  const current = garmentSwatches[swatchIdx];

  return (
    <div className="flex h-full flex-col justify-between gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`text-sm font-semibold ${dark ? "text-sky" : "text-primary"}`}>{current.rack}</p>
          <h3 className="mt-1 font-display text-2xl font-bold tracking-[-0.02em]">{current.category}</h3>
          <p className={`mt-1 text-sm ${dark ? "text-white/65" : "text-navy/65"}`}>
            Warna kain terekstrak: {current.name}
          </p>
        </div>
        <span
          className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ring-1 ${
            dark ? "bg-white/10 text-white ring-white/15" : "bg-white text-navy ring-navy/10"
          }`}
        >
          {current.price}
        </span>
      </div>

      {/* Stylized garment silhouette tinted live by the selected swatch */}
      <div
        className={`relative grid place-items-center overflow-hidden rounded-2xl px-6 py-10 ring-1 transition-colors duration-500 ${
          dark ? "bg-night/70 ring-white/10" : "bg-white ring-navy/10"
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-12 bottom-5 h-6 rounded-full blur-xl transition-colors duration-500"
          style={{ backgroundColor: current.hex, opacity: dark ? 0.35 : 0.25 }}
        />
        <svg viewBox="0 0 240 210" className="relative h-44 w-auto" aria-hidden="true">
          {/* Hanger */}
          <path
            d="M120 22c0-7 6-11 11-9 5 2 6 8 1 12l-12 7v8"
            fill="none"
            stroke={dark ? "#8FCDF3" : "#1D3557"}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M120 40 72 60M120 40l48 20"
            fill="none"
            stroke={dark ? "#8FCDF3" : "#1D3557"}
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Garment body */}
          <path
            d="M95 52c10 10 40 10 50 0l27 12 20 44-24 12-10-24v90c-22 6-54 6-76 0V96l-10 24-24-12 20-44 27-12Z"
            fill={current.hex}
            stroke={dark ? "#F4F8FB" : "#1D3557"}
            strokeOpacity={dark ? "0.28" : "0.18"}
            strokeWidth="2.5"
            strokeLinejoin="round"
            className="transition-colors duration-500"
          />
          {/* Soft fabric fold highlights */}
          <path
            d="M120 62v124M102 88v92M138 88v92"
            stroke="#FFFFFF"
            strokeOpacity={current.hex === "#CFEFF2" ? "0.45" : "0.2"}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5" role="group" aria-label="Pilih warna kain pratinjau">
          {garmentSwatches.map((swatch, idx) => {
            const active = idx === swatchIdx;
            return (
              <button
                key={swatch.name}
                type="button"
                onClick={() => setSwatchIdx(idx)}
                aria-label={`Pilih warna ${swatch.name}`}
                aria-pressed={active}
                className={`flex size-9 items-center justify-center rounded-full ring-2 transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
                  active
                    ? dark
                      ? "scale-105 ring-sky"
                      : "scale-105 ring-primary"
                    : dark
                      ? "ring-white/20 hover:scale-105"
                      : "ring-navy/15 hover:scale-105"
                }`}
              >
                <span className="size-6 rounded-full" style={{ backgroundColor: swatch.hex }} />
              </button>
            );
          })}
        </div>
        <Link
          href="/simulation"
          className={`inline-flex items-center gap-2 text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cornflower ${
            dark ? "text-sky" : "text-primary"
          }`}
        >
          Coba ruang butik 3D <ArrowUpRight />
        </Link>
      </div>
    </div>
  );
}

function MapStage({ dark }: { dark: boolean }) {
  const [selectedId, setSelectedId] = useState(mapStores[0].id);
  const store = mapStores.find((item) => item.id === selectedId) ?? mapStores[0];

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <div
        className={`relative h-64 overflow-hidden rounded-2xl ring-1 ${
          dark ? "bg-night ring-white/10" : "bg-[#eaf7fa] ring-navy/10"
        }`}
      >
        {/* Stylized spatial street map grid */}
        <svg viewBox="0 0 420 260" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path
            d="M-10 190 C90 155, 165 215, 260 170 S370 110, 440 130"
            fill="none"
            stroke={dark ? "#1D3557" : "#8FCDF3"}
            strokeOpacity={dark ? "0.9" : "0.45"}
            strokeWidth="22"
            strokeLinecap="round"
          />
          <g stroke={dark ? "#ffffff" : "#1D3557"} strokeOpacity={dark ? "0.1" : "0.12"} strokeWidth="1.5">
            <path d="M40 0 L110 260M155 0 L205 260M280 0 L315 260M365 0 L395 260" />
            <path d="M0 58 L420 42M0 128 L420 112M0 208 L420 194" />
          </g>
          {/* Building blocks */}
          <g fill={dark ? "#1D3557" : "#FFFFFF"} fillOpacity={dark ? "0.7" : "0.85"}>
            <rect x="64" y="68" width="44" height="28" rx="6" />
            <rect x="200" y="54" width="52" height="30" rx="6" />
            <rect x="315" y="132" width="46" height="32" rx="6" />
            <rect x="128" y="156" width="48" height="26" rx="6" />
          </g>
        </svg>

        {mapStores.map((pin) => {
          const active = pin.id === store.id;
          return (
            <button
              key={pin.id}
              type="button"
              onClick={() => setSelectedId(pin.id)}
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
              aria-pressed={active}
              aria-label={`Pilih toko ${pin.name} di ${pin.city}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full px-3 py-1.5 text-xs font-semibold shadow-sm ring-2 transition-transform focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
                active
                  ? "z-10 scale-105 bg-primary text-white ring-white"
                  : dark
                    ? "bg-navy text-white ring-sky/40 hover:scale-105"
                    : "bg-white text-navy ring-primary/30 hover:scale-105"
              }`}
            >
              {pin.name}
            </button>
          );
        })}
      </div>

      <div
        className={`flex flex-col justify-between gap-4 rounded-2xl p-5 ring-1 sm:flex-row sm:items-center ${
          dark ? "bg-night/70 ring-white/10" : "bg-white ring-navy/10"
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-display text-lg font-bold">{store.name}</span>
            <span className={dark ? "text-white/55" : "text-navy/55"}>
              {store.city} ({store.distance})
            </span>
          </div>
          <p className={`mt-1 text-sm ${dark ? "text-white/70" : "text-navy/70"}`}>{store.highlight}</p>
          <p className={`mt-2 text-xs font-medium ${dark ? "text-sky" : "text-primary"}`}>
            Rating {store.rating} dari {store.reviews} ulasan pembeli
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower"
        >
          Buka Peta <ArrowUpRight />
        </Link>
      </div>
    </div>
  );
}

function FittingStage({ dark }: { dark: boolean }) {
  const [size, setSize] = useState<"S" | "M" | "L" | "XL">("M");
  const [layer, setLayer] = useState<"Atasan" | "Bawahan" | "Sepatu">("Atasan");

  const fitNote: Record<"S" | "M" | "L" | "XL", string> = {
    S: "Potongan pas di bahu — cocok untuk siluet ramping.",
    M: "Rekomendasi paling seimbang untuk proporsi standar.",
    L: "Jatuh kain lebih rileks untuk tampilan kasual.",
    XL: "Ruang gerak lega dengan efek oversized ringan.",
  };

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <div
        className={`relative overflow-hidden rounded-2xl p-6 ring-1 ${
          dark ? "bg-night/75 ring-white/10" : "bg-white ring-navy/10"
        }`}
      >
        {/* Mirror corner guides */}
        <span aria-hidden="true" className={`absolute left-4 top-4 h-5 w-5 border-l-2 border-t-2 ${dark ? "border-sky/60" : "border-primary/50"}`} />
        <span aria-hidden="true" className={`absolute right-4 top-4 h-5 w-5 border-r-2 border-t-2 ${dark ? "border-sky/60" : "border-primary/50"}`} />
        <span aria-hidden="true" className={`absolute bottom-4 left-4 h-5 w-5 border-b-2 border-l-2 ${dark ? "border-sky/60" : "border-primary/50"}`} />
        <span aria-hidden="true" className={`absolute bottom-4 right-4 h-5 w-5 border-b-2 border-r-2 ${dark ? "border-sky/60" : "border-primary/50"}`} />

        <div className="flex flex-col items-center justify-center py-5 text-center">
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold ${
              dark ? "bg-sky/15 text-sky" : "bg-ice text-navy"
            }`}
          >
            <span className="size-2 rounded-full bg-primary" />
            Cermin AR: {layer}, Ukuran {size}
          </div>
          <p className="mt-5 max-w-sm font-display text-2xl font-bold leading-snug tracking-[-0.02em]">
            Pelacakan tubuh langsung di browser
          </p>
          <p className={`mt-2.5 max-w-md text-sm leading-6 ${dark ? "text-white/70" : "text-navy/70"}`}>
            {fitNote[size]} Jika tidak memakai kamera, tersedia juga mode unggah foto statis.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pilih lapisan pakaian">
          {(["Atasan", "Bawahan", "Sepatu"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setLayer(item)}
              aria-pressed={layer === item}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
                layer === item
                  ? "bg-primary text-white ring-primary"
                  : dark
                    ? "bg-white/5 text-white/80 ring-white/15 hover:bg-white/10"
                    : "bg-white text-navy ring-navy/15 hover:bg-ice/60"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Pilih ukuran">
          {(["S", "M", "L", "XL"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setSize(option)}
              aria-pressed={size === option}
              className={`grid size-8 place-items-center rounded-lg text-xs font-bold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
                size === option
                  ? dark
                    ? "bg-sky text-navy ring-sky"
                    : "bg-navy text-white ring-navy"
                  : dark
                    ? "bg-white/5 text-white/75 ring-white/15 hover:bg-white/10"
                    : "bg-white text-navy ring-navy/15 hover:bg-ice/60"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function VirtyStage({ dark }: { dark: boolean }) {
  const [demoIdx, setDemoIdx] = useState(0);
  const demo = virtyDemos[demoIdx];

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Contoh perintah untuk Virty">
        {virtyDemos.map((item, idx) => (
          <button
            key={item.badge}
            type="button"
            onClick={() => setDemoIdx(idx)}
            aria-pressed={idx === demoIdx}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ring-1 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
              idx === demoIdx
                ? "bg-primary text-white ring-primary"
                : dark
                  ? "bg-white/5 text-white/80 ring-white/15 hover:bg-white/10"
                  : "bg-white text-navy ring-navy/15 hover:bg-ice/60"
            }`}
          >
            {item.badge}
          </button>
        ))}
      </div>

      <div
        className={`space-y-4 rounded-2xl p-5 ring-1 ${
          dark ? "bg-night/75 ring-white/10" : "bg-white ring-navy/10"
        }`}
      >
        <div className="flex justify-end">
          <p className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm leading-6 text-white">
            &ldquo;{demo.prompt}&rdquo;
          </p>
        </div>

        <div
          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
            dark ? "bg-navy/90 text-sky" : "bg-ice/75 text-navy"
          }`}
        >
          <span className="size-2 shrink-0 rounded-full bg-primary" />
          Virty: {demo.action}
        </div>

        <div className="flex items-start gap-3">
          <span
            className={`grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold ${
              dark ? "bg-sky text-navy" : "bg-navy text-white"
            }`}
          >
            V
          </span>
          <p className={`text-sm leading-6 ${dark ? "text-white/85" : "text-navy/85"}`}>{demo.result}</p>
        </div>
      </div>

      <p className={`text-xs leading-5 ${dark ? "text-white/55" : "text-navy/60"}`}>
        Pencarian produk terbuka untuk semua pengguna; penambahan dan perubahan stok hanya bisa dilakukan pemilik toko terverifikasi.
      </p>
    </div>
  );
}

export default function FeaturesSection({ dark }: { dark: boolean }) {
  const [activeId, setActiveId] = useState<FeatureId>("boutique");

  return (
    <section
      id="fitur"
      aria-labelledby="features-title"
      className={`border-t px-6 py-24 transition-colors duration-700 md:px-12 lg:px-16 lg:py-28 ${
        dark
          ? "border-white/10 bg-[#101e33] text-white"
          : "border-navy/10 bg-white text-navy"
      }`}
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <h2
            id="features-title"
            className="font-display text-4xl font-bold leading-[1.08] tracking-[-0.025em] sm:text-5xl"
          >
            Dari peta kota sampai ruang pas di layar.
          </h2>
          <p className={`mt-5 text-lg leading-[1.8] ${dark ? "text-white/70" : "text-navy/70"}`}>
            Virtualy menyatukan etalase butik 3D, lokasi toko nyata, uji coba kamera AR, dan bantuan Virty dalam satu perjalanan belanja yang utuh.
          </p>
        </div>

        <div className="mt-14 grid gap-10 lg:grid-cols-12 lg:items-stretch lg:gap-12">
          {/* Interactive feature list */}
          <div className="flex flex-col divide-y lg:col-span-5" role="tablist" aria-label="Fitur utama Virtualy">
            {features.map((feature) => {
              const active = feature.id === activeId;
              return (
                <button
                  key={feature.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`feature-panel-${feature.id}`}
                  id={`feature-tab-${feature.id}`}
                  onClick={() => setActiveId(feature.id)}
                  className={`group relative py-6 pl-5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cornflower ${
                    dark ? "border-white/10" : "border-navy/10"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-5 left-0 top-5 w-[3px] rounded-full transition-colors ${
                      active
                        ? dark
                          ? "bg-sky"
                          : "bg-primary"
                        : dark
                          ? "bg-white/10 group-hover:bg-white/30"
                          : "bg-navy/10 group-hover:bg-navy/25"
                    }`}
                  />
                  <span
                    className={`block font-display text-xl font-bold tracking-[-0.02em] transition-colors sm:text-2xl ${
                      active
                        ? dark
                          ? "text-white"
                          : "text-navy"
                        : dark
                          ? "text-white/55 group-hover:text-white/85"
                          : "text-navy/55 group-hover:text-navy/85"
                    }`}
                  >
                    {feature.title}
                  </span>
                  <span
                    className={`mt-1.5 block text-sm leading-6 ${
                      active
                        ? dark
                          ? "text-sky"
                          : "text-primary"
                        : dark
                          ? "text-white/50"
                          : "text-navy/55"
                    }`}
                  >
                    {feature.summary}
                  </span>
                  {active && (
                    <span className={`mt-3 block text-sm leading-7 ${dark ? "text-white/75" : "text-navy/75"}`}>
                      {feature.detail}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Interactive preview stage */}
          <div
            role="tabpanel"
            id={`feature-panel-${activeId}`}
            aria-labelledby={`feature-tab-${activeId}`}
            className={`rounded-3xl p-6 ring-1 transition-colors duration-500 sm:p-8 lg:col-span-7 ${
              dark
                ? "bg-navy/65 ring-white/10"
                : "bg-[#f4fbfc] ring-navy/10"
            }`}
          >
            {activeId === "boutique" && <BoutiqueStage dark={dark} />}
            {activeId === "map" && <MapStage dark={dark} />}
            {activeId === "fitting" && <FittingStage dark={dark} />}
            {activeId === "virty" && <VirtyStage dark={dark} />}
          </div>
        </div>
      </div>
    </section>
  );
}
