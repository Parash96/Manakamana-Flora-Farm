"use client";

import { MAX_OPTIONS, MAX_OPTION_LABEL } from "@/data/schemas";
import { DELIVERY_LOADS, type DeliveryLoad, type ProductOption } from "@/data/types";
import { Switch } from "./Switch";
import { btnGhost, input, label as labelCls } from "./ui";

/** One editable size row. `rowId` is client-only; `key` exists only for a size the product already has. */
export interface SizeRow {
  rowId: string;
  key?: string;
  en: string;
  ne: string;
  price: string;
  inStock: boolean;
  /** Delivery load tag; "" = not set (the shop uses the default for the size). */
  load: DeliveryLoad | "";
}

const LOAD_LABEL: Record<DeliveryLoad, string> = {
  heavy: "Heavy (needs a car), e.g. 25 kg soil, large pots",
  pot: "Pot (more than 4 pots in an order needs a car)",
  small: "Small item (more than 10 in an order needs a car)",
  none: "Does not count (tools, seeds)",
};

// Row ids end up in DOM ids, so the first render (server and browser) must agree: loaded rows get an id
// from their position, and only rows the owner adds in the browser use the counter.
let counter = 0;

export function rowsFromOptions(options: ProductOption[], existing: boolean, generation = ""): SizeRow[] {
  return options.map((o, i) => ({
    rowId: `size-${generation.replace(/[^a-z0-9]/gi, "")}-${i}`,
    ...(existing ? { key: o.key } : {}),
    en: o.label.en,
    ne: o.label.ne,
    price: !existing && o.price === 0 ? "" : String(o.price), // a new plant has no price yet
    inStock: o.inStock,
    load: o.load ?? "",
  }));
}

export function blankRow(): SizeRow {
  return { rowId: `size-new-${++counter}`, en: "", ne: "", price: "", inStock: true, load: "" };
}

/** Editor for a plant's size options: names (EN and NE), price, in-stock, add / remove / reorder. */
export function SizesEditor({ rows, onChange }: { rows: SizeRow[]; onChange: (rows: SizeRow[]) => void }) {
  const patch = (rowId: string, p: Partial<SizeRow>) => onChange(rows.map((r) => (r.rowId === rowId ? { ...r, ...p } : r)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-base/70">
        These are the sizes shoppers can choose, in this order. Renaming a size keeps it working in carts and past orders. The Nepali name is optional and falls back to English.
      </p>
      <ul className="space-y-3">
        {rows.map((r, i) => {
          const n = i + 1;
          return (
            <li key={r.rowId} aria-label={`Size ${n}`} className="space-y-3 rounded-xl border border-base/15 bg-cream/40 p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${r.rowId}-en`} className={labelCls}>Size {n} name (English)</label>
                  <input id={`${r.rowId}-en`} value={r.en} maxLength={MAX_OPTION_LABEL} onChange={(e) => patch(r.rowId, { en: e.target.value })} className={input} />
                </div>
                <div>
                  <label htmlFor={`${r.rowId}-ne`} className={labelCls}>Size {n} name (Nepali)</label>
                  <input id={`${r.rowId}-ne`} value={r.ne} maxLength={MAX_OPTION_LABEL} lang="ne" onChange={(e) => patch(r.rowId, { ne: e.target.value })} className={input} />
                </div>
              </div>
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label htmlFor={`${r.rowId}-price`} className={labelCls}>Size {n} price (Rs.)</label>
                  <input
                    id={`${r.rowId}-price`}
                    inputMode="numeric"
                    value={r.price}
                    onChange={(e) => patch(r.rowId, { price: e.target.value.replace(/[^\d]/g, "") })}
                    className={input}
                  />
                </div>
                <Switch checked={r.inStock} onChange={(v) => patch(r.rowId, { inStock: v })} label={`Size ${n} in stock`} />
              </div>
              <div>
                <label htmlFor={`${r.rowId}-load`} className={labelCls}>Size {n} delivery load</label>
                <select
                  id={`${r.rowId}-load`}
                  value={r.load}
                  onChange={(e) => patch(r.rowId, { load: e.target.value as SizeRow["load"] })}
                  className={input}
                >
                  <option value="">Default for this size</option>
                  {DELIVERY_LOADS.map((l) => (
                    <option key={l} value={l}>{LOAD_LABEL[l]}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={btnGhost} disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move size ${n} up`}>Up</button>
                <button type="button" className={btnGhost} disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label={`Move size ${n} down`}>Down</button>
                <button
                  type="button"
                  className={btnGhost}
                  disabled={rows.length <= 1}
                  onClick={() => onChange(rows.filter((x) => x.rowId !== r.rowId))}
                  aria-label={`Remove size ${n}`}
                >
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <button type="button" className={btnGhost} disabled={rows.length >= MAX_OPTIONS} onClick={() => onChange([...rows, blankRow()])}>
        Add a size
      </button>
      {rows.length >= MAX_OPTIONS && <p className="text-sm text-base/70">A plant can have up to {MAX_OPTIONS} sizes.</p>}
    </div>
  );
}
