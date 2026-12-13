import type { Product } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { relatedPlants } from "@/shop/query";
import { toCardProduct } from "@/shop/cardProduct";
import { ProductCard } from "./ProductCard";

/** Up to four more plants from the same category (server component). */
export function RelatedPlants({ products, current, lang }: { products: Product[]; current: Product; lang: Lang }) {
  const list = relatedPlants(products, current, 4);
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="related-title" className="mx-auto max-w-[90rem] px-5 pb-24 md:px-8">
      <h2 id="related-title" className="mb-8 font-heading text-[clamp(2rem,4vw,3rem)] leading-tight text-cream">
        {t("product.related", lang)}
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
        {list.map((p) => (
          <li key={p.id}>
            <ProductCard product={toCardProduct(p)} lang={lang} />
          </li>
        ))}
      </ul>
    </section>
  );
}
