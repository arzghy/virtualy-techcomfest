// Katalog fotografis tiga contoh produk dari butik lokal.
import Image from "next/image";

import { collection } from "./boutique-collection";

export default function AudienceBuyerCard() {
  return (
    <ul className="boutique-lookbook" aria-label="Contoh koleksi butik lokal">
      {collection.map(product => (
        <li key={product.photo}>
          <figure>
            <Image src={`/images/landing/catalog-${product.photo}.webp`} alt={product.name}
              width={720} height={720} sizes="(min-width: 768px) 31vw, 92vw" />
            <figcaption>
              <p className="lookbook-store">{product.store}</p>
              <h3>{product.name}</h3>
              <div className="lookbook-price">
                <strong>{product.price}</strong>
                <span>Stok {product.stock}</span>
              </div>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
