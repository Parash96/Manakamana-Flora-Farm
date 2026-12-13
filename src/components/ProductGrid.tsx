import type { Product } from "@/data/types";
import type { Lang } from "@/i18n/t";
import { toCardProduct } from "@/shop/cardProduct";
import { ProductCard } from "./ProductCard";

/** The shop's card grid (2 columns on phones, 3 from md, 4 from xl). Server component. */
export function ProductGrid({ products, lang }: { products: Product[]; lang: Lang }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-4">
      {products.map((p, i) => (
        <li key={p.id}>
          <ProductCard product={toCardProduct(p)} lang={lang} priority={i < 4} />
        </li>
      ))}
    </ul>
  );
}
