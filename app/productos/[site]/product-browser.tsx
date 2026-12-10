"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ImageSquare, MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { searchProducts, type Product } from "@/lib/products";
import { ApplicationSign } from "./application-sign";

/** The search stays in the address (?q=), so phrase links and shared searches open it filled in. */
export function ProductBrowser({ products, initialQuery, one, many, keywordsLabel = "Para qué sirve", threeColumns = false }: {
  products: Product[]; initialQuery: string; one: string; many: string; keywordsLabel?: string; threeColumns?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const results = searchProducts(products, query);
  const searchLabel = `Buscá por nombre o ${keywordsLabel.toLowerCase()}`;
  const imageSizes = threeColumns ? "(max-width: 1239px) 33vw, 400px" : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 400px";
  const change = (value: string) => {
    setQuery(value);
    const url = new URL(window.location.href);
    if (value.trim()) url.searchParams.set("q", value); else url.searchParams.delete("q");
    window.history.replaceState(null, "", url);
  };
  return <>
    <label className="p-search">
      <span className="sr-only">{searchLabel}</span>
      <span className="p-search-box">
        <MagnifyingGlass size={22} aria-hidden="true" />
        <input type="search" placeholder={searchLabel} value={query} onChange={e => change(e.target.value)} autoComplete="off" />
      </span>
    </label>
    <p className="sr-only" role="status">{results.length === 1 ? `1 ${one}` : `${results.length} ${many}`}</p>
    {results.length > 0
      ? <ul className={threeColumns ? "p-grid grid-cols-3 max-md:mt-6 max-md:gap-x-2.5 max-md:gap-y-6" : "p-grid"}>
        {results.map(product => <li key={product.id}>
          <Link href={`/${product.slug}`} className="p-card">
            <span className="p-photo">
              {product.image
                ? <Image src={product.image} alt="" fill sizes={imageSizes} unoptimized />
                : <ImageSquare size={48} className={threeColumns ? "max-md:size-8" : undefined} aria-hidden="true" />}
            </span>
            <h2 className={threeColumns ? "max-md:mt-2 max-md:text-lg max-md:leading-tight" : undefined}>{product.name}</h2>
          </Link>
          <ApplicationSign application={product.application} compactOnMobile={threeColumns} />
        </li>)}
      </ul>
      : <p className="p-empty">No encontramos {many} para “{query.trim()}”. Probá con otra palabra.</p>}
  </>;
}
