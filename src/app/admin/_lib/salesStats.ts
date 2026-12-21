import { nepalDayNumber } from "@/lib/orderId";
import type { Order } from "@/data/types";
import { derivePayment, isPaymentPending } from "@/lib/paymentState";
import { orderTotal } from "@/lib/orderTotal";

export type StatsPeriod = "day" | "week" | "month" | "year";
export const STATS_PERIODS: { key: StatsPeriod; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
];

export interface StatsBucket {
  label: string;
  /** Short axis label. */
  short: string;
  count: number;
  /** Paid revenue (plants + delivery). */
  revenue: number;
  current: boolean;
}

export interface SalesStats {
  count: number;
  revenuePaid: number;
  unpaidTotal: number;
  buckets: StatsBucket[];
}

const DAY_MS = 86_400_000;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Civil date of a Nepal day number (days since 1970-01-01). */
function civil(dn: number) {
  const d = new Date(dn * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay() };
}

interface Spec {
  /** Bucket key of a Nepal day number; keys are consecutive integers. */
  keyOf: (dn: number) => number;
  size: number;
  label: (key: number) => { label: string; short: string };
}

const SPECS: Record<StatsPeriod, Spec> = {
  day: {
    size: 7,
    keyOf: (dn) => dn,
    label: (k) => {
      const c = civil(k);
      return { label: `${WEEKDAY[c.wd]} ${c.d} ${MONTH[c.m]}`, short: `${WEEKDAY[c.wd]} ${c.d}` };
    },
  },
  week: {
    size: 8,
    // 1970-01-01 was a Thursday, so (dn + 4) % 7 is the weekday (0 = Sunday); the key is the week number counted from a Sunday.
    keyOf: (dn) => Math.floor((dn + 4) / 7),
    label: (k) => {
      const c = civil(k * 7 - 4);
      return { label: `Week of ${c.d} ${MONTH[c.m]}`, short: `${c.d} ${MONTH[c.m]}` };
    },
  },
  month: {
    size: 12,
    keyOf: (dn) => {
      const c = civil(dn);
      return c.y * 12 + c.m;
    },
    label: (k) => {
      const y = Math.floor(k / 12);
      const m = k % 12;
      return { label: `${MONTH[m]} ${y}`, short: m === 0 ? `${MONTH[m]} ${String(y).slice(2)}` : MONTH[m] };
    },
  },
  year: {
    size: 5,
    keyOf: (dn) => civil(dn).y,
    label: (k) => ({ label: String(k), short: String(k) }),
  },
};

/**
 * Orders and paid revenue for the current day / week / month / year in Nepal time (Gregorian months, weeks
 * start Sunday), plus bars for the last few periods. Cancelled orders are left out. Paid = derivePayment says
 * paid (gateway or owner mark); unpaid = still pending. Amounts are orderTotal (plants + delivery).
 */
export function statsFor(orders: Order[], period: StatsPeriod, now: Date): SalesStats {
  const spec = SPECS[period];
  const cur = spec.keyOf(nepalDayNumber(now));
  const first = cur - spec.size + 1;
  const buckets: StatsBucket[] = Array.from({ length: spec.size }, (_, i) => ({
    ...spec.label(first + i),
    count: 0,
    revenue: 0,
    current: first + i === cur,
  }));
  let count = 0;
  let revenuePaid = 0;
  let unpaidTotal = 0;
  for (const o of orders) {
    if (o.status === "cancelled") continue;
    const key = spec.keyOf(nepalDayNumber(new Date(o.createdAt)));
    if (key < first || key > cur) continue;
    const pay = derivePayment(o);
    const total = orderTotal(o);
    const b = buckets[key - first];
    b.count++;
    if (pay.state === "paid") b.revenue += total;
    if (key === cur) {
      count++;
      if (pay.state === "paid") revenuePaid += total;
      else if (isPaymentPending(pay)) unpaidTotal += total;
    }
  }
  return { count, revenuePaid, unpaidTotal, buckets };
}
