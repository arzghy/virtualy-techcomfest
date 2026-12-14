// Pemilik bisa mencoba mengatur stok dan memilih produk yang tampil di rak.
"use client";

import Image from "next/image";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import { collection } from "./boutique-collection";
import "./boutique-inventory.css";

const initialProducts = collection.map(product => ({ ...product, active: product.photo !== "sand" }));
const extraProduct = {
  photo: "", name: "Rok Lipit Harian", store: "Ruang Kain · Cihapit",
  price: "Rp 199.000", stock: 8, active: true,
};

export default function AudienceOwnerCard() {
  const [products, setProducts] = useState(initialProducts);
  const hasExtra = products.some(product => product.name === extraProduct.name);
  const active = products.filter(product => product.active).length;
  const total = products.reduce((sum, product) => sum + product.stock, 0);

  function update(name: string, change: (product: typeof extraProduct) => typeof extraProduct) {
    setProducts(current => current.map(product => product.name === name ? change(product) : product));
  }

  return (
    <div className="boutique-inventory">
      <header className="inventory-heading">
        <div>
          <h3>Kelola koleksi</h3>
          <p role="status">Simulasi butik · {active} produk tampil · {total} unit stok</p>
        </div>
        <button type="button" className="inventory-add"
          onClick={() => setProducts(current => hasExtra ? initialProducts : [...current, extraProduct])}>
          {hasExtra ? <RotateCcw size={16} /> : <Plus size={16} />}
          {hasExtra ? "Reset demo" : "Tambah produk contoh"}
        </button>
      </header>
      <ul aria-label="Inventaris butik">
        {products.map(product => (
          <li key={product.name} className="inventory-row">
            <div className="inventory-product">
              {product.photo ? (
                <Image src={`/images/landing/catalog-${product.photo}.webp`} alt=""
                  width={96} height={96} sizes="80px" />
              ) : <span className="inventory-swatch" aria-label="Sampel kain lipit" role="img" />}
              <div>
                <h4>{product.name}</h4>
                <p>{product.price}</p>
              </div>
            </div>
            <label className="inventory-status">
              <input type="checkbox" checked={product.active} aria-label={`Tampilkan ${product.name} di rak`}
                onChange={() => update(product.name, item => ({ ...item, active: !item.active }))} />
              Tampil di rak
            </label>
            <div className="inventory-stock">
              <span>Stok</span>
              <div className="inventory-stepper">
                <button type="button" aria-label={`Kurangi stok ${product.name}`} disabled={!product.stock}
                  onClick={() => update(product.name, item => ({ ...item, stock: Math.max(0, item.stock - 1) }))}>
                  <Minus size={16} />
                </button>
                <output aria-label={`Stok ${product.name}`}>{product.stock}</output>
                <button type="button" aria-label={`Tambah stok ${product.name}`}
                  onClick={() => update(product.name, item => ({ ...item, stock: item.stock + 1 }))}>
                  <Plus size={16} />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
