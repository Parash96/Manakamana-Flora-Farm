import { OrdersList } from "../../_components/OrdersList";
import { Segmented } from "../../_components/Segmented";
import { getMonthOrders } from "../../_lib/recentOrders";
import { HISTORY_RANGES, historyOrders, parseHistoryRange, recentOrders, unseenCount, RECENT_DAYS } from "../../_lib/orderView";

export const dynamic = "force-dynamic";

/** Recent orders (last 7 days) first; "History" looks back up to a month, grouped by day. */
export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ view?: string; range?: string | string[] }> }) {
  const sp = await searchParams;
  const history = sp.view === "history";
  const range = parseHistoryRange(sp.range);
  const now = new Date();
  const all = await getMonthOrders();
  const unseen = unseenCount(all);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Orders view"
          current={history ? "history" : "recent"}
          items={[
            { key: "recent", label: "Recent orders", href: "/admin/orders" },
            { key: "history", label: "Order history", href: `/admin/orders?view=history&range=${range}` },
          ]}
        />
        {history && (
          <Segmented
            label="History range"
            current={range}
            items={HISTORY_RANGES.map((r) => ({ key: r.key, label: r.label, href: `/admin/orders?view=history&range=${r.key}` }))}
          />
        )}
      </div>
      {history ? (
        <section aria-label="Order history" className="space-y-3">
          <p className="text-sm text-base/70">Looks back up to 30 days. Newest first, grouped by the day the order came in (Nepal time).</p>
          <OrdersList orders={historyOrders(all, range, now)} groupByDay empty="No orders in this period." />
        </section>
      ) : (
        <section aria-label="Recent orders" className="space-y-3">
          <p className="text-sm text-base/70" aria-live="polite">
            Last {RECENT_DAYS} days{unseen > 0 ? ` · ${unseen} not opened yet` : ""}
          </p>
          <OrdersList orders={recentOrders(all, now)} empty="No orders in the last 7 days." />
        </section>
      )}
    </div>
  );
}
