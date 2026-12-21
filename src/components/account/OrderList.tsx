import Link from "next/link";
import type { AccountOrder } from "@/lib/customerAccount";
import { localePath } from "@/i18n/paths";
import { t, type DictKey, type Lang } from "@/i18n/t";
import { Price } from "@/components/Price";

const fmtDate = (iso: string, lang: Lang) =>
  new Date(iso).toLocaleDateString(lang === "ne" ? "ne-NP" : "en-GB", { timeZone: "Asia/Kathmandu", day: "numeric", month: "short", year: "numeric" });

export function OrderList({ orders, lang }: { orders: AccountOrder[]; lang: Lang }) {
  if (orders.length === 0) return <p className="text-cream/70">{t("acct.ordersEmpty", lang)}</p>;
  return (
    <ul className="space-y-4">
      {orders.map((o) => (
        <li key={o.id} className="rounded-2xl border border-cream/15 bg-cream/[0.04] p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold text-cream">{t("acct.orderNo", lang, { id: o.id })}</h3>
            <span className="text-sm text-cream/70">{fmtDate(o.createdAt, lang)}</span>
          </div>
          <p className="mt-1 flex flex-wrap gap-2 text-sm">
            <span className="rounded-full bg-cream/10 px-3 py-0.5 text-cream">{t(`acct.status.${o.status}` as DictKey, lang)}</span>
            <span className="rounded-full bg-cream/10 px-3 py-0.5 text-cream">{t(o.paid ? "acct.orderPaid" : "acct.orderUnpaid", lang)}</span>
          </p>
          <ul className="mt-3 space-y-1 text-sm text-cream/85">
            {o.items.map((i, k) => (
              <li key={k} className="flex justify-between gap-3">
                <span>
                  {i.qty} × {i.name} <span className="text-cream/60">({i.optionLabel})</span>
                </span>
                <Price amount={i.lineTotal} lang={lang} />
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between border-t border-cream/10 pt-3 font-semibold text-cream">
            <span>{t("acct.orderTotal", lang)}</span>
            <Price amount={o.total} lang={lang} />
          </p>
          <Link href={localePath(lang, `/order/${o.id}`)} className="mt-3 inline-block text-sm underline underline-offset-4 text-leaf hover:text-cream">
            {t("acct.orderView", lang)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
