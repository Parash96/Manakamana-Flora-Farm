import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { LocalStore } from "@/data/localStore";
import { __setStoreForTests } from "@/data/store";
import { makeProduct } from "./fixtures";
import { PLANT_OPTIONS } from "@/data/types";

export async function setupStore() {
  const dir = await mkdtemp(path.join(tmpdir(), "mff-api-"));
  const store = new LocalStore({ dir });
  __setStoreForTests(store);
  await store.upsertProduct(makeProduct());
  await store.upsertProduct(
    makeProduct({
      id: "p2",
      slug: "tulip",
      name: "Tulip",
      options: PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 200, inStock: o.key !== "pot-big" })),
    }),
  );
  return { store, cleanup: async () => { __setStoreForTests(undefined); await rm(dir, { recursive: true, force: true }); } };
}

/** Our own eSewa ID + QR set up in settings (what the owner does in Admin -> Settings). */
export async function enableManualEsewa(store: LocalStore) {
  const s = await store.getSettings();
  await store.saveSettings({ ...s, payments: { ...s.payments, esewa: { show: true, id: "9800000000", name: "Owner", qrUrl: "/uploads/qr-esewa-1-960.webp" } } });
}

export function post(url: string, body: unknown, ip = "1.2.3.4"): Request {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

export function tomorrowNepal(plusDays = 1): string {
  const d = new Date(Date.now() + (5 * 60 + 45) * 60000 + plusDays * 86400000);
  return d.toISOString().slice(0, 10);
}
