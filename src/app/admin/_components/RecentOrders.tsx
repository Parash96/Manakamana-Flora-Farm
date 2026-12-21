import Link from "next/link";
import type { Order } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { orderTotal } from "@/lib/orderTotal";
import { nepalDateTime } from "../_lib/format";
import { isUnseen } from "../_lib/orderView";
import { PaymentStatus } from "./PaymentStatus";
import { card } from "./ui";

/** Dashboard card: the newest orders of the last 7 days. Links only; opening one happens on the Orders page. */
export function RecentOrders({ orders, limit = 5 }: { orders: Order[]; limit?: number }) {
  const shown = orders.slice(0, limit);
  return (
    <section aria-labelledby="recent-orders" className={card}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="recent-orders" className="text-lg font-semibold">Recent orders</h2>
        <Link href="/admin/orders" className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4">
          {orders.length > shown.length ? `See all ${orders.length}` : "Open orders"}
        </Link>
      </div>
      {shown.length === 0 ? (
        <p className="mt-1 text-sm text-base/70">No orders in the last 7 days.</p>
      ) : (
        <ul className="mt-1 divide-y divide-base/10">
          {shown.map((o) => {
            const fresh = isUnseen(o);
            return (
              <li key={o.id} data-state={fresh ? "new" : "seen"} className={`transition-opacity focus-within:opacity-100 hover:opacity-100 ${fresh ? "" : "opacity-70"}`}>
                <Link href="/admin/orders" className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base">
                  <span className="min-w-0 flex-1 basis-40">
                    <span className="flex items-center gap-2">
                      <span className="font-semibold">{o.id}</span>
                      {fresh && <span className="rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-base">New</span>}
                    </span>
                    <span className="block text-sm text-base/70">
                      <time dateTime={o.createdAt}>{nepalDateTime(o.createdAt)}</time> · {o.name}
                    </span>
                  </span>
                  <PaymentStatus order={o} />
                  <span className="font-semibold">{formatNpr(orderTotal(o), "en")}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
