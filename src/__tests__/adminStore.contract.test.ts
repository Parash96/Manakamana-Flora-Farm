import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { LocalStore } from "@/data/localStore";
import { SupabaseStore } from "@/data/supabaseStore";
import type { DataStore } from "@/data/store";
import { AdminStorageMissing } from "@/data/helpers";
import type { AdminCredentials } from "@/data/types";

const base: AdminCredentials = { username: "admin", email: "o@x.np", passwordHash: "scrypt$a$b", sv: 0 };
const now = new Date("2026-12-18T10:00:00Z");
const live = new Date(now.getTime() + 60_000).toISOString();

type Err = { code: string; message: string } | null;

/** Tiny fake of the one table the admin store touches, with the compare-and-set behaviour of Postgres. */
function fakeAdminClient(opts: { error?: Err; writeError?: Err } = {}) {
  let row: { id: number; data: AdminCredentials } | null = null;
  const client = {
    from(table: string) {
      if (table !== "admin_credentials") throw new Error(`unexpected table ${table}`);
      const filters: Array<[string, unknown]> = [];
      let patch: { data: AdminCredentials } | null = null;
      const matches = () =>
        row !== null &&
        filters.every(([c, v]) =>
          c === "id" ? row!.id === v
          : c === "data->>resetTokenHash" ? row!.data.resetTokenHash === v
          : c === "data->>rev" ? String(row!.data.rev ?? 0) === v
          : false);
      const b2 = (out: unknown) => { const p = Promise.resolve(out) as Promise<unknown> & { select: () => Promise<unknown> }; p.select = () => Promise.resolve(out); return p; };
      const b: Record<string, unknown> = {
        select() { return b; },
        eq(c: string, v: unknown) { filters.push([c, v]); return b; },
        update(p: { data: AdminCredentials }) { patch = p; return b; },
        maybeSingle: () => Promise.resolve(opts.error ? { data: null, error: opts.error } : { data: matches() ? row : null, error: null }),
        upsert(r: { id: number; data: AdminCredentials }, o?: { ignoreDuplicates?: boolean }) {
          if (opts.writeError) return Promise.resolve({ data: null, error: opts.writeError });
          if (row && o?.ignoreDuplicates) return b2({ data: [], error: null });
          row = { ...r };
          return b2({ data: [{ id: 1 }], error: null });
        },
        then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) {
          let out: unknown;
          if (patch && opts.writeError) out = { data: null, error: opts.writeError };
          else if (patch && matches()) { row = { ...row!, data: patch.data }; out = { data: [{ id: 1 }], error: null }; }
          else out = { data: [], error: null };
          return Promise.resolve(out).then(res, rej);
        },
      };
      return b;
    },
  };
  return client as unknown as SupabaseClient;
}

const stores: Array<[string, () => Promise<{ store: DataStore; cleanup: () => Promise<void> }>]> = [
  [
    "LocalStore",
    async () => {
      const dir = await mkdtemp(path.join(tmpdir(), "mff-admin-"));
      return { store: new LocalStore({ dir }), cleanup: () => rm(dir, { recursive: true, force: true }) };
    },
  ],
  ["SupabaseStore (fake client)", async () => ({ store: new SupabaseStore(fakeAdminClient()), cleanup: async () => {} })],
];

describe.each(stores)("admin credentials contract: %s", (_name, make) => {
  let store: DataStore;
  let cleanup: () => Promise<void>;
  beforeEach(async () => ({ store, cleanup } = await make()));
  afterEach(() => cleanup());

  it("is null before anything is saved, then round-trips", async () => {
    expect(await store.getAdminCredentials()).toBeNull();
    await store.saveAdminCredentials(base);
    expect(await store.getAdminCredentials()).toMatchObject(base);
  });

  it("consumeResetToken: right hash, in time -> sets password, bumps sv, clears token, once only", async () => {
    await store.saveAdminCredentials({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
    expect(await store.consumeResetToken("h1", "scrypt$new$hash", now)).toBe(true);
    expect(await store.getAdminCredentials()).toMatchObject({ ...base, passwordHash: "scrypt$new$hash", sv: 1 });
    expect(await store.consumeResetToken("h1", "scrypt$other$hash", now)).toBe(false);
    expect((await store.getAdminCredentials())!.passwordHash).toBe("scrypt$new$hash");
  });

  it("consumeResetToken refuses a wrong hash, an expired token and a missing record", async () => {
    expect(await store.consumeResetToken("h1", "x", now)).toBe(false);
    await store.saveAdminCredentials({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
    expect(await store.consumeResetToken("h2", "x", now)).toBe(false);
    expect(await store.consumeResetToken("h1", "x", new Date(now.getTime() + 120_000))).toBe(false);
    expect(await store.getAdminCredentials()).toMatchObject({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
  });

  it("createAdminCredentials inserts only when no record exists", async () => {
    expect(await store.createAdminCredentials(base)).toBe(true);
    expect(await store.createAdminCredentials({ ...base, username: "other" })).toBe(false);
    expect((await store.getAdminCredentials())!.username).toBe("admin");
  });

  it("updateAdminCredentials is a compare-and-set on the write counter", async () => {
    await store.saveAdminCredentials(base); // rev 0
    expect(await store.updateAdminCredentials(0, { ...base, email: "a@x.np" })).toBe(true);
    expect((await store.getAdminCredentials())!).toMatchObject({ email: "a@x.np", rev: 1 });
    // a writer that read rev 0 can no longer write
    expect(await store.updateAdminCredentials(0, { ...base, email: "stale@x.np" })).toBe(false);
    expect((await store.getAdminCredentials())!.email).toBe("a@x.np");
  });

  it("a stale token write cannot revert a password reset that landed in between", async () => {
    await store.saveAdminCredentials({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
    const stale = (await store.getAdminCredentials())!; // forgot-password read
    expect(await store.consumeResetToken("h1", "scrypt$new$hash", now)).toBe(true); // reset lands
    expect(await store.updateAdminCredentials(stale.rev ?? 0, { ...stale, resetTokenHash: "h2", resetExpiresAt: live })).toBe(false);
    const c = (await store.getAdminCredentials())!;
    expect(c).toMatchObject({ passwordHash: "scrypt$new$hash", sv: 1 });
    expect(c.resetTokenHash).toBeUndefined();
  });

  it("consuming a token bumps the write counter", async () => {
    await store.saveAdminCredentials({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
    await store.consumeResetToken("h1", "x", now);
    expect((await store.getAdminCredentials())!.rev).toBe(1);
  });

  it("concurrent consumes: exactly one wins", async () => {
    await store.saveAdminCredentials({ ...base, resetTokenHash: "h1", resetExpiresAt: live });
    const r = await Promise.all([store.consumeResetToken("h1", "a", now), store.consumeResetToken("h1", "b", now)]);
    expect(r.filter(Boolean)).toHaveLength(1);
  });
});

describe("SupabaseStore admin credentials: errors", () => {
  it("table missing (42P01 / PGRST205) means no record", async () => {
    for (const code of ["42P01", "PGRST205"]) {
      const s = new SupabaseStore(fakeAdminClient({ error: { code, message: "missing" } }));
      expect(await s.getAdminCredentials()).toBeNull();
    }
  });
  it("any other database error fails closed (throws, never null)", async () => {
    const s = new SupabaseStore(fakeAdminClient({ error: { code: "08006", message: "connection" } }));
    await expect(s.getAdminCredentials()).rejects.toThrow(/getAdminCredentials/);
    await expect(s.consumeResetToken("h", "x", now)).rejects.toThrow();
  });
  it("writes to a missing table raise AdminStorageMissing (migration 0002 not run)", async () => {
    const s = new SupabaseStore(fakeAdminClient({ writeError: { code: "42P01", message: "no table" } }));
    await expect(s.saveAdminCredentials(base)).rejects.toBeInstanceOf(AdminStorageMissing);
    await expect(s.updateAdminCredentials(0, base)).rejects.toBeInstanceOf(AdminStorageMissing);
  });
});
