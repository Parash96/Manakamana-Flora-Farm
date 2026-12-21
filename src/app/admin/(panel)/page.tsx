import Link from "next/link";
import { redirect } from "next/navigation";
import { getStore } from "@/data/store";
import { hasAdminSession } from "@/lib/adminSession";
import { launchChecklist } from "../_lib/checklist";
import { parsePeriod, rankSales } from "../_lib/salesRanking";
import { Checklist } from "../_components/Checklist";
import { RecentOrders } from "../_components/RecentOrders";
import { SalesCard } from "../_components/SalesCard";
import { SalesSummary } from "../_components/SalesSummary";
import { statsFor } from "../_lib/salesStats";
import { recentOrders, isUnseen, pendingPaymentCount } from "../_lib/orderView";
import { card } from "../_components/ui";

export const dynamic = "force-dynamic";

/** Supabase returns at most this many rows per query, so rankings are based on the newest ones. */
const ORDER_CAP = 1000;

const PERIODS = [
  { key: "30d", label: "Last 30 days", href: "/admin" },
  { key: "all", label: "All time", href: "/admin?period=all" },
] as const;

/** Admin home: stat tiles, best and lowest sellers (last 30 days or all time), launch checklist. */
export default async function Dashboard({ searchParams }: { searchParams: Promise<{ period?: string | string[] }> }) {
  // The panel layout checks too; the page never relies on it alone.
  if (!(await hasAdminSession())) redirect("/admin/login");
  const period = parsePeriod((await searchParams).period);
  const store = getStore();
  const [products, orders, leads, settings] = await Promise.all([
    store.listProducts(),
    store.listOrders(),
    store.listLeads(),
    store.getSettings(),
  ]);
  const referenceCount = products.filter((p) => p.priceIsReference).length;
  const outOfStock = products.filter((p) => !p.inStock).length;
  const optionsOut = products.reduce((n, p) => n + p.options.filter((o) => !o.inStock).length, 0);
  const telegramConfigured = !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID;
  const untaggedSupplyCount = products.filter((p) => p.category === "supplies").reduce((n, p) => n + p.options.filter((o) => !o.load).length, 0);
  const items = launchChecklist({ settings, telegramConfigured, referenceCount, untaggedSupplyCount });
  const now = new Date();
  const { best, lowest } = rankSales(orders, products, { now, period });

  const stats = [
    { label: "New orders", value: orders.filter((o) => o.status === "new").length, href: "/admin/orders", sub: `${orders.filter(isUnseen).length} not opened yet` },
    { label: "Payment pending", value: pendingPaymentCount(orders), href: "/admin/orders?view=history&range=30d&pay=pending", sub: "open orders not paid yet" },
    { label: "New leads", value: leads.filter((l) => l.status === "new").length, href: "/admin/leads" },
    { label: "Out of stock", value: outOfStock, href: "/admin/products", sub: `${optionsOut} sizes out` },
    { label: "Reference prices left", value: referenceCount, href: "/admin/products?ref=1" },
  ];

  return (
    <div className="space-y-5">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {stats.map((s) => (
          <li key={s.label}>
            <Link href={s.href} className={`${card} block min-h-24 hover:bg-white/70`}>
              <span className="block font-heading text-4xl font-semibold">{s.value}</span>
              <span className="block text-sm font-medium text-base/80">{s.label}</span>
              {s.sub && <span className="block text-xs text-base/60">{s.sub}</span>}
            </Link>
          </li>
        ))}
      </ul>

      <SalesSummary
        stats={{ day: statsFor(orders, "day", now), week: statsFor(orders, "week", now), month: statsFor(orders, "month", now), year: statsFor(orders, "year", now) }}
      />

      <RecentOrders orders={recentOrders(orders, now)} />

      <div className="space-y-3">
        <nav aria-label="Sales period" className="inline-flex rounded-xl border border-base/15 bg-white p-1">
          {PERIODS.map((p) => (
            <Link
              key={p.key}
              href={p.href}
              aria-current={period === p.key ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium ${
                period === p.key ? "bg-base text-cream" : "text-base/80 hover:bg-base/5"
              }`}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <div className="grid gap-3 md:grid-cols-2">
          <SalesCard id="best-sellers" title="Best sellers" rows={best} empty="No sales yet — this fills in once orders come in." />
          <SalesCard id="lowest-sellers" title="Lowest sellers" rows={lowest} empty="No products in stock." />
        </div>
        {orders.length >= ORDER_CAP ? <p className="text-sm text-base/70">Based on the newest 1,000 orders</p> : null}
      </div>

      <Checklist items={items} />
    </div>
  );
}
