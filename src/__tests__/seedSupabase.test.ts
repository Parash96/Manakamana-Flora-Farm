import { describe, expect, it } from "vitest";
import { seedSupabase, type SeedClient } from "@/data/seedSupabase";
import { buildSeedProducts } from "@/data/seed";

function fake() {
  const calls: Array<{ table: string; rows: unknown; opts?: { onConflict?: string; ignoreDuplicates?: boolean } }> = [];
  const db: SeedClient = {
    from: (table) => ({
      upsert: async (rows, opts) => {
        calls.push({ table, rows, opts });
        return { error: null };
      },
    }),
  };
  return { db, calls };
}

describe("seedSupabase", () => {
  it("upserts every seed product and the default settings, keeping existing rows by default", async () => {
    const { db, calls } = fake();
    const r = await seedSupabase(db);
    const expected = buildSeedProducts();
    expect(r.products).toBe(expected.length);
    const products = calls.find((c) => c.table === "products")!;
    const rows = products.rows as Array<{ id: string; slug: string; data: { id: string } }>;
    expect(rows).toHaveLength(expected.length);
    expect(rows[0]).toMatchObject({ id: expected[0].id, slug: expected[0].slug, data: { id: expected[0].id } });
    expect(products.opts).toEqual({ onConflict: "id", ignoreDuplicates: true });
    const settings = calls.find((c) => c.table === "settings")!;
    expect(settings.rows).toMatchObject({ id: 1, data: { address: expect.stringContaining("Hattigauda") } });
    expect(settings.opts?.ignoreDuplicates).toBe(true);
  });

  it("overwrites with force", async () => {
    const { db, calls } = fake();
    const r = await seedSupabase(db, { force: true });
    expect(r.overwrote).toBe(true);
    expect(calls.every((c) => c.opts?.ignoreDuplicates === false)).toBe(true);
  });

  it("throws with the table name when supabase returns an error", async () => {
    const db: SeedClient = { from: (t) => ({ upsert: async () => ({ error: t === "settings" ? { message: "nope" } : null }) }) };
    await expect(seedSupabase(db)).rejects.toThrow("settings: nope");
  });
});
