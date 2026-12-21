import { getStore } from "@/data/store";
import { OrdersList } from "../../_components/OrdersList";
import { Segmented } from "../../_components/Segmented";
import { getMonthOrders } from "../../_lib/recentOrders";
import { HISTORY_RANGES, PAY_FILTERS, filterByPayment, historyOrders, parsePayFilter, parseHistoryRange, recentOrders, unseenCount, RECENT_DAYS } from "../../_lib/orderView";

export const dynamic = "force-dynamic";

/** Recent orders (last 7 days) first; "History" looks back up to a month, grouped by day. */
export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ view?: string; range?: string | string[]; pay?: string | string[] }> }) {
  const sp = await searchParams;
  const history = sp.view === "history";
  const range = parseHistoryRange(sp.range);
  const pay = parsePayFilter(sp.pay);
  const now = new Date();
  // The URL is the state: every link keeps the other two choices (view, range, payment filter).
  const href = (v: "recent" | "history", r: string, p: string) => {
    const q = new URLSearchParams();
    if (v === "history") {
      q.set("view", "history");
      q.set("range", r);
    }
    if (p !== "all") q.set("pay", p);
    const qs = q.toString();
    return `/admin/orders${qs ? `?${qs}` : ""}`;
  };
  const all = await getMonthOrders();
  const unseen = unseenCount(all);
  // Orders placed while logged in show their account's email. Optional: any failure (e.g. migration 0003 not run) just hides it.
  const accountEmails: Record<string, string> = {};
  if (all.some((o) => o.customerId)) {
    try {
      for (const c of await getStore().listCustomers()) accountEmails[c.id] = c.email;
    } catch {
      /* hidden */
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Orders view"
          current={history ? "history" : "recent"}
          items={[
            { key: "recent", label: "Recent orders", href: href("recent", range, pay) },
            { key: "history", label: "Order history", href: href("history", range, pay) },
          ]}
        />
        {history && (
          <Segmented
            label="History range"
            current={range}
            items={HISTORY_RANGES.map((r) => ({ key: r.key, label: r.label, href: href("history", r.key, pay) }))}
          />
        )}
        <Segmented
          label="Payment filter"
          current={pay}
          items={PAY_FILTERS.map((f) => ({ key: f.key, label: f.label, href: href(history ? "history" : "recent", range, f.key) }))}
        />
      </div>
      {history ? (
        <section aria-label="Order history" className="space-y-3">
          <p className="text-sm text-base/70">Looks back up to 30 days. Newest first, grouped by the day the order came in (Nepal time).</p>
          <OrdersList accountEmails={accountEmails} key={`history-${range}-${pay}`} orders={filterByPayment(historyOrders(all, range, now), pay)} groupByDay empty={pay === "all" ? "No orders in this period." : "No orders match this payment filter in this period."} />
        </section>
      ) : (
        <section aria-label="Recent orders" className="space-y-3">
          <p className="text-sm text-base/70" aria-live="polite">
            Last {RECENT_DAYS} days{unseen > 0 ? ` · ${unseen} not opened yet` : ""}
          </p>
          <OrdersList accountEmails={accountEmails} key={`recent-${pay}`} orders={filterByPayment(recentOrders(all, now), pay)} empty={pay === "all" ? "No orders in the last 7 days." : "No orders match this payment filter in the last 7 days."} />
        </section>
      )}
    </div>
  );
}
