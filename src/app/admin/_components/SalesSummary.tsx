"use client";

import { useState } from "react";
import { formatNpr } from "@/lib/money";
import { STATS_PERIODS, type SalesStats, type StatsPeriod } from "../_lib/salesStats";
import { card } from "./ui";

type Metric = "revenue" | "count";
const PERIOD_NOUN: Record<StatsPeriod, string> = { day: "today", week: "this week", month: "this month", year: "this year" };

function Toggle<T extends string>({ label, value, onChange, items }: { label: string; value: T; onChange: (v: T) => void; items: { key: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl border border-base/15 bg-white p-1">
      {items.map((i) => (
        <button
          key={i.key}
          type="button"
          aria-pressed={value === i.key}
          onClick={() => onChange(i.key)}
          className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base ${
            value === i.key ? "bg-base text-cream" : "text-base/80 hover:bg-base/5"
          }`}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

/** Plain SVG bars. The last (current) bar is solid, the earlier ones lighter. A hidden table carries the same numbers. */
function BarChart({ stats, metric, title }: { stats: SalesStats; metric: Metric; title: string }) {
  const values = stats.buckets.map((b) => (metric === "revenue" ? b.revenue : b.count));
  const max = Math.max(...values, 1);
  const n = values.length;
  const W = 100;
  const H = 52;
  const slot = W / n;
  const bw = slot * 0.62;
  const fmt = (v: number) => (metric === "revenue" ? formatNpr(v, "en") : `${v} order${v === 1 ? "" : "s"}`);
  const summary = `${title}: ${stats.buckets.map((b, i) => `${b.label} ${fmt(values[i])}`).join("; ")}`;
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${W} ${H + 12}`} role="img" aria-label={summary} className="h-44 w-full" preserveAspectRatio="none">
        <line x1="0" x2={W} y1={H} y2={H} stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.4" vectorEffect="non-scaling-stroke" className="text-base" />
        {stats.buckets.map((b, i) => {
          const h = values[i] === 0 ? 0 : Math.max((values[i] / max) * (H - 4), 1.2);
          return (
            <rect key={b.label} x={i * slot + (slot - bw) / 2} y={H - h} width={bw} height={h} className={b.current ? "fill-base" : "fill-leaf"} data-current={b.current || undefined}>
              <title>{`${b.label}: ${fmt(values[i])}`}</title>
            </rect>
          );
        })}
      </svg>
      <div aria-hidden="true" className="grid text-center text-[11px] leading-tight text-base/70" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {stats.buckets.map((b) => (
          <span key={b.label} className={b.current ? "font-semibold text-base" : ""}>{b.short}</span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th>Period</th><th>Orders</th><th>Paid revenue</th></tr></thead>
        <tbody>
          {stats.buckets.map((b) => (
            <tr key={b.label}><th scope="row">{b.label}</th><td>{b.count}</td><td>{formatNpr(b.revenue, "en")}</td></tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Dashboard sales summary: orders and paid revenue for the current day / week / month / year (Nepal time), with a bar chart. */
export function SalesSummary({ stats }: { stats: Record<StatsPeriod, SalesStats> }) {
  const [period, setPeriod] = useState<StatsPeriod>("day");
  const [metric, setMetric] = useState<Metric>("revenue");
  const s = stats[period];
  const cur = s.buckets.find((b) => b.current)!;
  const noun = PERIOD_NOUN[period];
  return (
    <section aria-labelledby="sales-summary" className={`${card} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="sales-summary" className="text-lg font-semibold">Sales summary</h2>
        <Toggle label="Sales period" value={period} onChange={setPeriod} items={STATS_PERIODS} />
      </div>
      <p className="text-sm text-base/70">{cur.label} · Nepal time{period === "month" || period === "year" ? ", Gregorian calendar" : ""}</p>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-cream p-3">
          <p className="m-0 text-sm font-medium text-base/80">Orders {noun}</p>
          <p data-testid="stat-count" className="m-0 font-heading text-4xl font-semibold tabular-nums">{s.count}</p>
          <p className="m-0 text-xs text-base/60">cancelled not counted</p>
        </div>
        <div className="rounded-xl bg-cream p-3">
          <p className="m-0 text-sm font-medium text-base/80">Revenue {noun}</p>
          <p data-testid="stat-revenue" className="m-0 font-heading text-2xl font-semibold tabular-nums sm:text-4xl">{formatNpr(s.revenuePaid, "en")}</p>
          <p className="m-0 text-xs text-base/60">paid orders, plants + delivery</p>
        </div>
      </div>
      <p data-testid="stat-unpaid" className="m-0 text-sm text-base/80">Not paid yet {noun}: <span className="font-semibold tabular-nums">{formatNpr(s.unpaidTotal, "en")}</span></p>
      <div className="space-y-3 pt-2">
        <Toggle label="Chart shows" value={metric} onChange={setMetric} items={[{ key: "revenue", label: "Revenue" }, { key: "count", label: "Orders" }]} />
        <BarChart stats={s} metric={metric} title={`${metric === "revenue" ? "Paid revenue" : "Orders"} by ${period}`} />
      </div>
    </section>
  );
}
