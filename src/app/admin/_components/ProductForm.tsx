"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CATEGORIES, type Category, type Product } from "@/data/types";
import { deleteProduct, saveProduct } from "../actions";
import type { ProductInput } from "../_lib/types";
import { explainFailure } from "../_lib/failure";
import { Field } from "./Field";
import { ImageManager } from "./ImageManager";
import { rowsFromOptions, SizesEditor, type SizeRow } from "./SizesEditor";
import { Switch } from "./Switch";
import { btnDanger, btnGhost, btnPrimary, card, errorText, input, label, okText } from "./ui";

const CATEGORY_LABEL: Record<Category, string> = {
  perennials: "Perennials", seasonal: "Seasonal", indoor: "Indoor", fruit: "Fruit", supplies: "Supplies",
};

export function ProductForm({ product, isNew }: { product: Product; isNew: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(product);
  const [slug, setSlug] = useState(product.slug);
  const [sizes, setSizes] = useState<SizeRow[]>(() => rowsFromOptions(product.options, !isNew));
  const [seenUpdated, setSeenUpdated] = useState(product.updatedAt);
  // A refreshed product (after a save) brings the stored sizes, with their keys, back into the editor.
  if (product.updatedAt !== seenUpdated) {
    setSeenUpdated(product.updatedAt);
    setSizes(rowsFromOptions(product.options, !isNew, product.updatedAt));
  }
  const [stockText, setStockText] = useState(product.stockQty == null ? "" : String(product.stockQty));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: ReactNode } | null>(null);
  /** A new product that was just saved: the form gives way to "Back to products" / "Add another product". */
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const set = <K extends keyof Product>(k: K, v: Product[K]) => setP((x) => ({ ...x, [k]: v }));
  const wasSupplies = product.category === "supplies";
  const categories = isNew ? CATEGORIES : CATEGORIES.filter((c) => (c === "supplies") === wasSupplies);

  function changeCategory(c: Category) {
    setP({ ...p, category: c, subcategory: c === "seasonal" ? (p.subcategory ?? "winter") : null });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    const input: ProductInput = {
      id: isNew ? undefined : p.id,
      slug,
      name: p.name,
      localName: p.localName,
      scientificName: p.scientificName,
      category: p.category,
      subcategory: p.subcategory,
      shortDescription: p.shortDescription,
      description: p.description,
      care: p.care,
      images: p.images,
      options: sizes.map((r) => ({
        ...(r.key ? { key: r.key } : {}),
        label: { en: r.en, ne: r.ne },
        price: Number(r.price || 0),
        inStock: r.inStock,
        ...(r.load ? { load: r.load } : {}),
      })),
      inStock: p.inStock,
      stockQty: stockText.trim() === "" ? null : Number(stockText),
      featured: p.featured,
      plantOfTheMonth: p.plantOfTheMonth,
    };
    try {
      const r = await saveProduct(input);
      if (r.ok) {
        // Rows now have stored keys: a second save must keep them, not make new ones.
        setSizes((rows) => rows.map((row, i) => ({ ...row, key: r.keys[i] ?? row.key })));
        if (isNew) {
          setAdded({ id: r.id, name: input.name.trim() });
          window.scrollTo?.({ top: 0 });
        } else {
          setMsg({ ok: true, text: "Saved. Going back to products…" });
          // Back to the list, scrolled to this plant, with a "Saved" note there.
          router.push(`/admin/products?saved=${encodeURIComponent(r.id)}#p-${r.id}`);
        }
      } else setMsg({ ok: false, text: r.error });
    } catch (e) {
      setMsg({ ok: false, text: await explainFailure(e, "Couldn't save. Check your connection and try again.") });
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    try {
      await deleteProduct(p.id);
      router.push("/admin/products");
    } catch (e) {
      setMsg({ ok: false, text: await explainFailure(e, "Couldn't delete. Try again.") });
    }
  }

  if (added) {
    return (
      <section className={`${card} space-y-4`} aria-live="polite">
        <p role="status" className={okText}>{added.name} added.</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href={`/admin/products?saved=${encodeURIComponent(added.id)}#p-${added.id}`} className={btnGhost}>
            <span aria-hidden="true">←</span> Back to products
          </Link>
          <button type="button" onClick={() => router.push(`/admin/products/new?again=${Date.now()}`)} className={btnPrimary}>
            + Add another product
          </button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Details</h2>
        <Field label="Name" value={p.name} onChange={(v) => set("name", v)} />
        <Field label="Local name (Nepali)" value={p.localName} onChange={(v) => set("localName", v)} />
        <Field label="Scientific name" value={p.scientificName} onChange={(v) => set("scientificName", v)} />
        <div>
          <label htmlFor="category" className={label}>Category</label>
          <select id="category" value={p.category} onChange={(e) => changeCategory(e.target.value as Category)} className={input}>
            {categories.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </div>
        {p.category === "seasonal" && (
          <div>
            <label htmlFor="sub" className={label}>Season</label>
            <select id="sub" value={p.subcategory ?? "winter"} onChange={(e) => set("subcategory", e.target.value as "winter" | "summer")} className={input}>
              <option value="winter">Winter</option>
              <option value="summer">Summer</option>
            </select>
          </div>
        )}
        <Field label="Short description" value={p.shortDescription} onChange={(v) => set("shortDescription", v)} />
        <Field label="Description" multiline value={p.description} onChange={(v) => set("description", v)} />
        <Field label="Web address (slug)" value={slug} onChange={setSlug} hint="Leave empty to make it from the name." />
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="text-xl font-semibold">Stock and prices</h2>
        {p.priceIsReference && <p className="text-sm text-base/70">These are reference prices. Saving this product confirms the prices shown.</p>}
        <div className="flex items-center justify-between rounded-xl bg-cream/60 pl-3">
          <span className="font-medium">Plant is in stock</span>
          <Switch checked={p.inStock} onChange={(v) => set("inStock", v)} label="Plant is in stock" />
        </div>
        <div>
          <label htmlFor="stock-qty" className={label}>Plants in stock (optional)</label>
          <input
            id="stock-qty"
            inputMode="numeric"
            autoComplete="off"
            placeholder="Not counted"
            value={stockText}
            onChange={(e) => setStockText(e.target.value.replace(/[^\d]/g, ""))}
            className={input}
          />
          <p className="mt-1 text-sm text-base/70">
            Counts the plant in all sizes together. Orders take units off automatically, and at 0 the shop shows it as out of stock. Leave empty to not count; the switches above still work.
          </p>
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="text-xl font-semibold">Sizes and prices</h2>
        <SizesEditor rows={sizes} onChange={setSizes} />
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="text-xl font-semibold">Show on the site</h2>
        <div className="flex items-center justify-between"><span>Featured</span><Switch checked={p.featured} onChange={(v) => set("featured", v)} label="Featured" /></div>
        <div className="flex items-center justify-between"><span>Pin as Plant of the Day</span><Switch checked={p.plantOfTheMonth} onChange={(v) => set("plantOfTheMonth", v)} label="Pin as Plant of the Day" /></div>
        <p className="text-sm text-base/70">When no plant is pinned, the home page shows a different in-stock plant every day.</p>
      </section>

      <section className={`${card} space-y-4`}>
        <h2 className="text-xl font-semibold">Care</h2>
        {(["sunlight", "water", "season", "height"] as const).map((k) => (
          <Field key={k} label={k[0].toUpperCase() + k.slice(1)} value={p.care[k]} onChange={(v) => set("care", { ...p.care, [k]: v })} />
        ))}
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="text-xl font-semibold">Photos</h2>
        <ImageManager images={p.images} onChange={(v) => set("images", v)} slugHint={slug} name={p.name} />
      </section>

      <div className="sticky bottom-4 z-10 space-y-2 pb-[env(safe-area-inset-bottom)]">
        {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? okText : errorText}>{msg.text}</p>}
        <button type="submit" disabled={saving} className={`${btnPrimary} w-full shadow-lg`}>{saving ? "Saving…" : "Save product"}</button>
      </div>
      {!isNew && <button type="button" onClick={remove} className={btnDanger}>Delete product</button>}
    </form>
  );
}
