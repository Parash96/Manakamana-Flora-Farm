"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { CATEGORIES, type Category, type Product } from "@/data/types";
import { formatNpr } from "@/lib/money";
import { applyBulkPrices, previewBulkPrices, type BulkPreview } from "../panelActions";
import { explainFailure } from "../_lib/failure";
import { btnGhost, btnPrimary, errorText, input, label as labelCls, okText } from "./ui";

const CATEGORY_LABEL: Record<Category, string> = {
  perennials: "Perennials", seasonal: "Seasonal", indoor: "Indoor", fruit: "Fruit", supplies: "Supplies",
};

type Mode = "percent" | "amount" | "set";

/**
 * Change the prices of a whole section at once: pick the section (and a size, or all), say how
 * (percent, rupees up or down, or one exact price), look at the old -> new table, then confirm.
 * The server recomputes everything from the stored prices; this form only sends the choices.
 */
export function BulkRates({ products }: { products: Product[] }) {
  const router = useRouter();
  const uid = useId();
  const [category, setCategory] = useState<Category>("perennials");
  const [season, setSeason] = useState<"" | "winter" | "summer">("");
  const [optionKey, setOptionKey] = useState("all");
  const [mode, setMode] = useState<Mode>("percent");
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [amount, setAmount] = useState("");
  const [preview, setPreview] = useState<Extract<BulkPreview, { ok: true }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: ReactNode } | null>(null);

  const inSection = products.filter((p) => p.category === category && (category !== "seasonal" || !season || p.subcategory === season));
  const plants = inSection.length;
  // Distinct sizes in this section, by key (first plant's English name wins), in first-seen order.
  const sizeNames = new Map<string, string>();
  for (const o of inSection.flatMap((p) => p.options)) if (!sizeNames.has(o.key)) sizeNames.set(o.key, o.label.en);
  const sizes = [...sizeNames.entries()];
  const sizeKey = sizes.some(([k]) => k === optionKey) ? optionKey : "all";
  const value = Number(amount);
  const request = {
    category,
    subcategory: category === "seasonal" && season ? season : null,
    optionKey: sizeKey,
    mode,
    value: mode === "set" || direction === "up" ? value : -value,
  };

  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPreview(null);
    setMessage(null);
  };

  async function showPreview(e: React.FormEvent) {
    e.preventDefault();
    if (!(value > 0)) return setMessage({ ok: false, text: "Enter a number above 0" });
    setBusy(true);
    setMessage(null);
    try {
      const r = await previewBulkPrices(request);
      if (r.ok) setPreview(r);
      else setMessage({ ok: false, text: r.error });
    } catch (err) {
      setMessage({ ok: false, text: await explainFailure(err, "Couldn't prepare the preview. Try again.") });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    try {
      const r = await applyBulkPrices(request, preview.fingerprint);
      if (r.ok) {
        setPreview(null);
        setAmount("");
        setMessage({ ok: true, text: `Updated ${r.prices} price${r.prices === 1 ? "" : "s"} on ${r.products} plant${r.products === 1 ? "" : "s"}.` });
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
      <form onSubmit={showPreview} className="space-y-4 border-t border-base/10 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${uid}-section`} className={labelCls}>Section</label>
            <select id={`${uid}-section`} value={category} onChange={(e) => { edit(setCategory)(e.target.value as Category); edit(setSeason)(""); edit(setOptionKey)("all"); }} className={input}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
            </select>
          </div>
          {category === "seasonal" && (
            <div>
              <label htmlFor={`${uid}-season`} className={labelCls}>Season</label>
              <select id={`${uid}-season`} value={season} onChange={(e) => edit(setSeason)(e.target.value as "" | "winter" | "summer")} className={input}>
                <option value="">Winter and summer</option>
                <option value="winter">Winter only</option>
                <option value="summer">Summer only</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor={`${uid}-size`} className={labelCls}>Size</label>
            <select id={`${uid}-size`} value={sizeKey} onChange={(e) => edit(setOptionKey)(e.target.value)} className={input}>
              <option value="all">All sizes</option>
              {sizes.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${uid}-mode`} className={labelCls}>Change by</label>
            <select id={`${uid}-mode`} value={mode} onChange={(e) => edit(setMode)(e.target.value as Mode)} className={input}>
              <option value="percent">Percentage (%)</option>
              <option value="amount">Fixed amount (Rs.)</option>
              <option value="set">Set exact price (Rs.)</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {mode !== "set" && (
            <div>
              <label htmlFor={`${uid}-dir`} className={labelCls}>Direction</label>
              <select id={`${uid}-dir`} value={direction} onChange={(e) => edit(setDirection)(e.target.value as "up" | "down")} className={`${input} !w-auto`}>
                <option value="up">Increase</option>
                <option value="down">Decrease</option>
              </select>
            </div>
          )}
          <div className="min-w-40 flex-1">
            <label htmlFor={`${uid}-value`} className={labelCls}>{mode === "percent" ? "Percentage" : "Rupees"}</label>
            <input id={`${uid}-value`} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => edit(setAmount)(e.target.value.replace(/[^\d.]/g, ""))} className={input} placeholder={mode === "percent" ? "10" : "50"} />
          </div>
          <button type="submit" disabled={busy} className={btnGhost}>Preview changes</button>
        </div>
        <p className="text-sm text-base/70">
          {plants} plant{plants === 1 ? "" : "s"} in this section. Prices are rounded to whole rupees and never go below Rs. 1. Nothing changes until you confirm.
        </p>
        {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? okText : errorText}>{message.text}</p>}

        {preview && (
          <section aria-label="Preview" className="space-y-3 rounded-xl bg-cream/60 p-3">
            <p className="font-medium" aria-live="polite">
              {preview.rows.length} price{preview.rows.length === 1 ? "" : "s"} on {preview.products} plant{preview.products === 1 ? "" : "s"} will change
              {preview.matched > preview.products ? ` (${preview.matched - preview.products} already match)` : ""}.
            </p>
            <div className="max-h-72 overflow-auto rounded-lg border border-base/10 bg-white" tabIndex={0} role="region" aria-label="Old and new prices">
              <table className="w-full min-w-[20rem] text-left text-sm">
                <thead className="sticky top-0 bg-white text-base/70">
                  <tr><th className="p-2 font-medium">Plant</th><th className="p-2 font-medium">Size</th><th className="p-2 text-right font-medium">Old → new</th></tr>
                </thead>
                <tbody className="divide-y divide-base/10">
                  {preview.rows.map((r) => (
                    <tr key={`${r.productId}:${r.optionKey}`}>
                      <td className="p-2">{r.name}</td>
                      <td className="p-2 text-base/80">{r.optionLabel}</td>
                      <td className="p-2 text-right whitespace-nowrap">{formatNpr(r.oldPrice, "en")} → <strong>{formatNpr(r.newPrice, "en")}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={confirm} disabled={busy} className={btnPrimary}>
                {busy ? "Saving…" : `Confirm: change ${preview.rows.length} price${preview.rows.length === 1 ? "" : "s"}`}
              </button>
              <button type="button" onClick={() => setPreview(null)} disabled={busy} className={btnGhost}>Cancel</button>
            </div>
          </section>
        )}
      </form>
    </details>
  );
}
