import { buildSeedProducts } from "./seed/index.ts";
import { defaultSettings } from "./helpers.ts";

/** The slice of the supabase-js client the seeder uses (so a test can pass a fake). */
export interface SeedClient {
  from(table: string): {
    upsert(rows: unknown, opts?: { onConflict?: string; ignoreDuplicates?: boolean }): PromiseLike<{ error: { message: string } | null }>;
  };
}

export interface SeedResult {
  products: number;
  settings: boolean;
  overwrote: boolean;
}

/**
 * Writes the seed catalog and default settings. Existing rows are left alone (so re-running never
 * undoes the owner's prices, stock or settings) unless `force` is set.
 */
export async function seedSupabase(db: SeedClient, opts: { force?: boolean } = {}): Promise<SeedResult> {
  const force = !!opts.force;
  const products = buildSeedProducts();
  const rows = products.map((p) => ({ id: p.id, slug: p.slug, category: p.category, sort_order: p.sortOrder, data: p }));
  const a = await db.from("products").upsert(rows, { onConflict: "id", ignoreDuplicates: !force });
  if (a.error) throw new Error(`products: ${a.error.message}`);
  const b = await db.from("settings").upsert({ id: 1, data: defaultSettings() }, { onConflict: "id", ignoreDuplicates: !force });
  if (b.error) throw new Error(`settings: ${b.error.message}`);
  return { products: products.length, settings: true, overwrote: force };
}
