import Image from "next/image";
import Link from "next/link";
import { formatNpr } from "@/lib/money";
import type { SalesRow } from "../_lib/salesRanking";
import { card } from "./ui";

/** Thumbnail: the 480 px variant of a seed photo (the loader picks it), or a leaf-coloured block. */
function Thumb({ src }: { src?: string }) {
  if (!src) return <span aria-hidden="true" className="block h-11 w-11 shrink-0 rounded-lg bg-leaf/25" />;
  return <Image src={src} alt="" width={44} height={44} sizes="44px" className="h-11 w-11 shrink-0 rounded-lg object-cover" />;
}

/**
 * One dashboard ranking card ("Best sellers" / "Lowest sellers"): rank, thumbnail, name, units
 * sold and revenue; each row opens the product's edit page (a deleted product has no link).
 */
export function SalesCard({ title, rows, empty, id }: { title: string; rows: SalesRow[]; empty: string; id: string }) {
  return (
    <section aria-labelledby={id} className={card}>
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-base/70">{empty}</p>
      ) : (
        <ol className="mt-2 divide-y divide-base/10">
          {rows.map((r, i) => {
            const body = (
              <>
                <span className="w-5 shrink-0 text-center font-heading text-lg font-semibold text-base/60">{i + 1}</span>
                <Thumb src={r.image} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="block text-sm text-base/70">
                    {r.units} sold{r.exists ? "" : " · no longer listed"}
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatNpr(r.revenue, "en")}</span>
              </>
            );
            return (
              <li key={r.productId}>
                {r.exists ? (
                  <Link href={`/admin/products/${r.productId}`} className="-mx-2 flex min-h-14 items-center gap-3 rounded-xl px-2 py-2 hover:bg-base/5">
                    {body}
                  </Link>
                ) : (
                  <div className="flex min-h-14 items-center gap-3 py-2">{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
