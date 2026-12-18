import type { SupabaseClient } from "@supabase/supabase-js";

/** In-memory fake of the supabase-js query builder (copy of the one in supabaseStore.test.ts, plus .is() and array upserts). */
export type Filter = { op: "eq" | "gte" | "lt" | "is"; col: string; val: unknown };

export function fakeClient() {
  const tables: Record<string, Record<string, unknown>[]> = {};
  const seq: Record<string, number> = {};
  const rpcCalls: Array<[string, unknown]> = [];
  /** Rows per upsert call, to prove a bulk write is ONE call. */
  const upserts: number[] = [];
  const t = (n: string) => (tables[n] ??= []);
  const pk = (n: string) => (n === "settings" ? "id" : n === "rate_hits" ? "__none" : "id");

  function from(table: string) {
    let mode: "select" | "update" | "delete" = "select";
    let patch: Record<string, unknown> = {};
    let head = false;
    let orderBy: { col: string; asc: boolean } | null = null;
    const filters: Filter[] = [];
    const get = (r: Record<string, unknown>, col: string): unknown => {
      const [head, ...rest] = col.split(/->>?/);
      let v: unknown = r[head];
      for (const k of rest) v = (v as Record<string, unknown> | undefined)?.[k];
      return rest.length && v != null ? String(v) : v;
    };
    const match = (r: Record<string, unknown>) =>
      filters.every((f) =>
        f.op === "is" ? get(r, f.col) == null : f.op === "eq" ? get(r, f.col) === f.val : f.op === "gte" ? String(r[f.col]) >= String(f.val) : String(r[f.col]) < String(f.val),
      );
    const exec = () => {
      let rows = t(table).filter(match);
      if (mode === "delete") {
        tables[table] = t(table).filter((r) => !match(r));
        return { data: null, error: null };
      }
      if (mode === "update") {
        rows.forEach((r) => Object.assign(r, patch));
        return { data: rows.map((r) => ({ id: r.id })), error: null };
      }
      if (orderBy) {
        const { col, asc } = orderBy;
        rows = [...rows].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
      }
      return head ? { data: null, count: rows.length, error: null } : { data: rows, error: null };
    };
    const b: Record<string, unknown> = {
      select(_c?: string, o?: { head?: boolean }) { head = !!o?.head; return b; },
      eq(col: string, val: unknown) { filters.push({ op: "eq", col, val }); return b; },
      gte(col: string, val: unknown) { filters.push({ op: "gte", col, val }); return b; },
      lt(col: string, val: unknown) { filters.push({ op: "lt", col, val }); return b; },
      is(col: string, val: unknown) { filters.push({ op: "is", col, val }); return b; },
      order(col: string, o: { ascending: boolean }) { orderBy = { col, asc: o.ascending }; return b; },
      maybeSingle() { const r = exec(); return Promise.resolve({ data: (r.data as unknown[] | null)?.[0] ?? null, error: null }); },
      insert(row: Record<string, unknown>) { t(table).push({ ...row }); return Promise.resolve({ error: null }); },
      upsert(input: Record<string, unknown> | Record<string, unknown>[]) {
        const k = pk(table);
        upserts.push(Array.isArray(input) ? input.length : 1);
        for (const row of Array.isArray(input) ? input : [input]) {
          const i = t(table).findIndex((r) => r[k] === row[k]);
          if (i >= 0) t(table)[i] = { ...row }; else t(table).push({ ...row });
        }
        return Promise.resolve({ error: null });
      },
      update(p: Record<string, unknown>) { mode = "update"; patch = p; return b; },
      delete() { mode = "delete"; return b; },
      then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) { return Promise.resolve(exec()).then(res, rej); },
    };
    return b;
  }
  const client = {
    from,
    rpc(name: string, args: { p_day: string }) {
      rpcCalls.push([name, args]);
      seq[args.p_day] = (seq[args.p_day] ?? 0) + 1;
      return Promise.resolve({ data: seq[args.p_day], error: null });
    },
  };
  return { client: client as unknown as SupabaseClient, tables, rpcCalls, upserts };
}

