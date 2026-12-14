// Etalase editorial dengan katalog pembeli dan contoh pengelolaan stok pemilik.
"use client";

import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import AudienceBuyerCard from "./AudienceBuyerCard";
import AudienceOwnerCard from "./AudienceOwnerCard";
import "./audience-lookbook.css";

export default function AudienceSection({
  dark,
  isLoggedIn = false,
}: {
  dark: boolean;
  isLoggedIn?: boolean;
}) {
  const [owner, setOwner] = useState(false);
  return (
    <section id="for-shops" aria-labelledby="audience-heading" className="boutique-editorial" data-dark={dark}>
      <div className="boutique-page">
        <header className="boutique-masthead">
          <h2 id="audience-heading">Satu etalase.<br />Dua pengalaman.</h2>
          <div className="boutique-intent">
            <div className="boutique-switch" role="group" aria-label="Pilih pengalaman">
              <button type="button" aria-pressed={!owner} onClick={() => setOwner(false)}>Pembeli</button>
              <button type="button" aria-pressed={owner} onClick={() => setOwner(true)}>Pemilik toko</button>
            </div>
            <p>{owner ? "Atur koleksi dan stok butikmu, lalu layani pembeli saat mereka datang mengambil pesanan."
              : "Lihat potongan, harga, dan asal butik sebelum memilih pakaian yang ingin kamu coba."}</p>
            <a href={owner ? (isLoggedIn ? "/dashboard" : "/login?next=/dashboard") : "#teleport-toko"}>
              {owner ? (isLoggedIn ? "Kelola toko di dashboard" : "Daftarkan tokomu") : "Jelajahi butik virtual"}{" "}
              <ArrowUpRight size={17} strokeWidth={1.75} aria-hidden="true" />
            </a>
          </div>
        </header>
        <div hidden={owner} className="boutique-panel"><AudienceBuyerCard /></div>
        <div hidden={!owner} className="boutique-panel"><AudienceOwnerCard /></div>
      </div>
    </section>
  );
}
