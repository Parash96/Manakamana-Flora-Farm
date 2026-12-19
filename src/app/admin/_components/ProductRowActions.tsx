"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Product } from "@/data/types";
import { deleteProduct, toggleStock } from "../actions";
import { explainFailure } from "../_lib/failure";
import { btnDanger, btnGhost } from "./ui";

/** Edit | Out of stock | Delete, side by side (they wrap on a narrow phone). */
export function ProductRowActions({
  product: p,
  onError,
  onDeleted,
}: {
  product: Product;
  onError: (message: ReactNode) => void;
  onDeleted: (id: string) => void;
}) {
  const router = useRouter();
  const [inStock, setInStock] = useState(p.inStock);
  const [seenProp, setSeenProp] = useState(p.inStock);
  const [busy, setBusy] = useState(false);
  if (p.inStock !== seenProp) {
    setSeenProp(p.inStock);
    setInStock(p.inStock);
  }
  const out = !inStock;

  async function toggle() {
    const next = !inStock;
    setInStock(next);
    setBusy(true);
    onError(null);
    try {
      await toggleStock(p.id, null, next);
    } catch (e) {
      setInStock(!next);
      onError(await explainFailure(e, "Couldn't save that change. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    setBusy(true);
    onError(null);
    try {
      await deleteProduct(p.id);
      onDeleted(p.id);
      router.refresh();
    } catch (e) {
      onError(await explainFailure(e, "Couldn't delete. Try again."));
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap justify-end gap-2">
      <Link href={`/admin/products/${p.id}`} aria-label={`Edit ${p.name}`} className={btnGhost}>
        Edit
      </Link>
      <button
        type="button"
        aria-pressed={out}
        aria-label={`${out ? "Out of stock" : "Mark out of stock"}: ${p.name}`}
        disabled={busy}
        onClick={toggle}
        className={`${btnGhost} ${out ? "!border-terracotta !bg-terracotta/25 font-semibold" : ""}`}
      >
        {out ? "Out of stock" : "Mark out of stock"}
      </button>
      <button type="button" disabled={busy} onClick={remove} aria-label={`Delete ${p.name}`} className={`${btnDanger} disabled:opacity-60`}>
        Delete
      </button>
    </div>
  );
}
