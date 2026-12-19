"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { BULK_MAX_AMOUNT } from "@/data/bulkPrice";
import { CATEGORIES, type Category, type Product } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { applyBulkPrices, previewBulkPrices, type BulkPreview } from "../panelActions";
import { explainFailure } from "../_lib/failure";
import { btnGhost, btnPrimary, errorText, input, label as labelCls, okText } from "./ui";

const CATEGORY_LABEL: Record<Category, string> = {
  perennials: "Perennials", seasonal: "Seasonal", indoor: "Indoor", fruit: "Fruit", supplies: "Supplies",
};

interface BulkRequest {
  category: Category;
  subcategory: "winter" | "summer" | null;
  prices: Record<string, number>;
}

interface SizeRow {
  key: string;
  en: string;
  ne: string;
  /** Prices of the plants that HAVE this size (Rs. 0 = unpriced). */
  prices: number[];
}

/**
 * Change the prices of a whole section at once: pick the section, type the new price for any of its
 * sizes (empty = leave unchanged), press Save, look at the old -> new table, then Confirm.
 * The server recomputes everything from the stored prices; this form only sends the typed prices.
 */
export function BulkRates({ products }: { products: Product[] }) {
  const router = useRouter();
  const uid = useId();
  const [category, setCategory] = useState<Category>("perennials");
  const [season, setSeason] = useState<"" | "winter" | "summer">("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  // What the server previewed, plus the exact request it was computed for (Confirm re-sends that, not the live inputs).
  const [preview, setPreview] = useState<{ data: Extract<BulkPreview, { ok: true }>; request: BulkRequest } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: ReactNode } | null>(null);

  const inSection = products.filter((p) => p.category === category && (category !== "seasonal" || !season || p.subcategory === season));
  const plants = inSection.length;
  // Distinct sizes in this section, by key (first plant's name wins), in first-seen order.
  const byKey = new Map<string, SizeRow>();
  for (const p of inSection) {
    for (const o of p.options) {
      const row = byKey.get(o.key) ?? { key: o.key, en: o.label.en, ne: o.label.ne, prices: [] };
      row.prices.push(o.price);
      byKey.set(o.key, row);
    }
  }
  const sizes = [...byKey.values()];
  const enCount = new Map<string, number>();
  for (const s of sizes) enCount.set(s.en, (enCount.get(s.en) ?? 0) + 1);

  const clear = () => {
    setPreview(null);
    setMessage(null);
  };
  const changeSection = (c: Category, s: "" | "winter" | "summer") => {
    setCategory(c);
    setSeason(s);
    setValues({});
    setRowErrors({});
    clear();
  };
  const typeIn = (key: string, raw: string) => {
    setValues((v) => ({ ...v, [key]: raw.replace(/\D/g, "") }));
    setRowErrors((e) => {
      if (!(key in e)) return e;
      const { [key]: _gone, ...rest } = e;
      return rest;
    });
    clear();
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const prices: Record<string, number> = {};
    const errors: Record<string, string> = {};
    for (const s of sizes) {
      const raw = values[s.key] ?? "";
      if (raw === "") continue;
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1 || n > BULK_MAX_AMOUNT) errors[s.key] = `Enter a price from Rs. 1 to Rs. ${BULK_MAX_AMOUNT}`;
      else prices[s.key] = n;
    }
    setRowErrors(errors);
    clear();
    if (Object.keys(errors).length > 0) return;
    if (Object.keys(prices).length === 0) return setMessage({ ok: false, text: "Type at least one new price" });
    setBusy(true);
    try {
      const request: BulkRequest = { category, subcategory: category === "seasonal" && season ? season : null, prices };
      const r = await previewBulkPrices(request);
      if (r.ok) setPreview({ data: r, request });
      else setMessage({ ok: false, text: r.error });
    } catch (err) {
      setMessage({ ok: false, text: await explainFailure(err, "Couldn't prepare the changes. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    try {
      const r = await applyBulkPrices(preview.request, preview.data.fingerprint);
      if (r.ok) {
        setPreview(null);
        setValues({});
        setMessage({ ok: true, text: `Saved: ${r.prices} price${r.prices === 1 ? "" : "s"} changed on ${r.products} plant${r.products === 1 ? "" : "s"}.` });
        router.refresh();
      } else {
        setPreview(null);
        setMessage({ ok: false, text: r.error });
      }
    } catch (err) {
      setMessage({ ok: false, text: await explainFailure(err, "Couldn't save the new prices. Nothing was changed. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-2xl border border-base/10 bg-white shadow-[0_1px_2px_rgba(15,26,20,0.05)]">
      <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-2xl p-4 font-heading text-lg font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-base">
        Change rates for a whole section
        <span className="font-sans text-sm font-normal text-base/70">open</span>
      </summary>
      <form onSubmit={save} className="space-y-4 border-t border-base/10 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-section`} className={labelCls}>Section</label>
            <select id={`${uid}-section`} value={category} onChange={(e) => changeSection(e.target.value as Category, "")} className={input}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </div>
          {category === "seasonal" && (
            <div>
              <label htmlFor={`${uid}-season`} className={labelCls}>Season</label>
              <select id={`${uid}-season`} value={season} onChange={(e) => changeSection(category, e.target.value as "" | "winter" | "summer")} className={input}>
                <option value="">Winter and summer</option>
                <option value="winter">Winter only</option>
                <option value="summer">Summer only</option>
              </select>
            </div>
          )}
        </div>
        <p className="text-sm text-base/70">
          {plants} plant{plants === 1 ? "" : "s"} in this section. Type the new price for each size you want to change; leave a size empty to keep its prices.
        </p>

        {sizes.length === 0 ? (
          <p className="text-sm text-base/70">There are no plants in this section yet.</p>
        ) : (
          <ul className="divide-y divide-base/10 rounded-xl border border-base/10">
            {sizes.map((s) => {
              const priced = s.prices.filter((x) => x > 0);
              const unpriced = s.prices.length - priced.length;
              const lo = Math.min(...priced);
              const hi = Math.max(...priced);
              const now = priced.length === 0 ? "not priced yet" : lo === hi ? `now ${formatNpr(lo, "en")}` : `now ${formatNpr(lo, "en")}–${formatNpr(hi, "en").replace(/^Rs\.\s*/, "")}`;
              const hint = `${s.prices.length} plant${s.prices.length === 1 ? "" : "s"} · ${now}${unpriced > 0 && priced.length > 0 ? ` · ${unpriced} unpriced` : ""}`;
              const id = `${uid}-p-${s.key}`;
              const err = rowErrors[s.key];
              return (
                <li key={s.key} className="grid gap-2 p-3 sm:grid-cols-[1fr_8rem] sm:items-center sm:gap-4">
                  <div className="min-w-0">
                    <label htmlFor={id} className="block font-medium">
                      {s.en}
                      {s.ne && s.ne !== s.en && <small className="ml-2 font-normal text-base/70">{s.ne}</small>}
                      {(enCount.get(s.en) ?? 0) > 1 && <small className="ml-2 font-normal text-base/60">({s.key})</small>}
                    </label>
                    <p id={`${id}-hint`} className="text-sm text-base/70">{hint}</p>
                    {err && <p id={`${id}-err`} role="alert" className="mt-1 text-sm font-medium text-red-800">{err}</p>}
                  </div>
                  <input
                    id={id}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={values[s.key] ?? ""}
                    onChange={(e) => typeIn(s.key, e.target.value)}
                    placeholder={priced.length > 0 && lo === hi ? String(lo) : "New price"}
                    aria-describedby={`${id}-hint${err ? ` ${id}-err` : ""}`}
                    aria-invalid={err ? true : undefined}
                    className={`${input} sm:w-32`}
                  />
                </li>
              );
            })}
          </ul>
        )}

        {sizes.length > 0 && !preview && (
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full sm:w-auto`}>{busy ? "Checking…" : "Save"}</button>
        )}
        {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? okText : errorText}>{message.text}</p>}

        {preview && (() => {
          const { rows, products: changedPlants, matched } = preview.data;
          const sizeCount = new Set(rows.map((r) => r.optionKey)).size;
          return (
            <section aria-label="Preview" className="space-y-3 rounded-xl bg-cream/60 p-3">
              <p className="font-medium" aria-live="polite">
                Change {sizeCount} size{sizeCount === 1 ? "" : "s"} on {changedPlants} plant{changedPlants === 1 ? "" : "s"}?
                {matched > changedPlants ? <span className="font-normal text-base/70"> ({matched - changedPlants} already match.)</span> : null}
              </p>
              <div className="max-h-72 overflow-auto rounded-lg border border-base/10 bg-white" tabIndex={0} role="region" aria-label="Old and new prices">
                <table className="w-full min-w-[20rem] text-left text-sm">
                  <thead className="sticky top-0 bg-white text-base/70">
                    <tr><th className="p-2 font-medium">Plant</th><th className="p-2 font-medium">Size</th><th className="p-2 text-right font-medium">Old → new</th></tr>
                  </thead>
                  <tbody className="divide-y divide-base/10">
                    {rows.map((r) => (
                      <tr key={`${r.productId}:${r.optionKey}`}>
                        <td className="p-2">{r.name}</td>
                        <td className="p-2 text-base/80">{r.optionLabel}</td>
                        <td className="p-2 text-right whitespace-nowrap">{formatNpr(r.oldPrice, "en")} → <strong>{formatNpr(r.newPrice, "en")}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={confirm} disabled={busy} className={btnPrimary}>
                  {busy ? "Saving…" : "Confirm"}
                </button>
                <button type="button" onClick={() => setPreview(null)} disabled={busy} className={btnGhost}>Cancel</button>
              </div>
            </section>
          );
        })()}
      </form>
    </details>
  );
}
