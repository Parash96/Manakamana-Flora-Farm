import Link from "next/link";
import { getStore } from "@/data/store";
import { launchChecklist } from "../_lib/checklist";
import { Checklist } from "../_components/Checklist";
import { card } from "../_components/ui";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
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
  const items = launchChecklist({ settings, telegramConfigured, referenceCount });

  const stats = [
    { label: "New orders", value: orders.filter((o) => o.status === "new").length, href: "/admin/orders" },
    { label: "New leads", value: leads.filter((l) => l.status === "new").length, href: "/admin/leads" },
    { label: "Out of stock", value: outOfStock, href: "/admin/products", sub: `${optionsOut} sizes out` },
    { label: "Reference prices left", value: referenceCount, href: "/admin/products?ref=1" },
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-semibold">Dashboard</h1>
      <ul className="grid grid-cols-2 gap-3">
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
      <Checklist items={items} />
    </div>
  );
}
