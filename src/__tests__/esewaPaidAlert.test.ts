import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { settleOrder } from "@/lib/esewaFlow";
import { checkStatus, type EsewaConfig } from "@/lib/esewa";
import { notifyOwner } from "@/lib/ownerNotify";
import { sendTelegram } from "@/lib/telegram";
import { buildPaidOnlineAlert } from "@/lib/ownerAlert";
import { setupStore } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn().mockResolvedValue({ ok: true }) }));
vi.mock("@/lib/ownerNotify", () => ({ notifyOwner: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/esewa", async (orig) => ({ ...(await orig<typeof import("@/lib/esewa")>()), checkStatus: vi.fn() }));

const cfg = { env: "test", productCode: "P", secretKey: "S", formUrl: "", statusUrl: "" } as EsewaConfig;
const notify = vi.mocked(notifyOwner);
const tg = vi.mocked(sendTelegram);
let ctx: Awaited<ReturnType<typeof setupStore>>;

async function pendingOrder() {
  return ctx.store.createOrder(
    {
      name: "Sita", phone: "+9779812345678", address: "x", area: "Pokhara", deliveryDate: "2026-12-30", payment: "eSewa",
      items: [{ productId: "p1", name: "Rose", optionKey: "k", optionLabel: "Pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
      subtotal: 100, delivery: "by-distance", status: "new", telegramSent: false, lang: "en",
      paymentStatus: "pending", esewa: { env: "test", uuids: ["u1"], attempts: 1 },
    },
    new Date(),
  );
}

beforeEach(async () => {
  ctx = await setupStore();
  notify.mockClear();
  tg.mockClear();
  vi.mocked(checkStatus).mockResolvedValue({ kind: "complete", refId: "REF1" } as never);
});
afterEach(() => ctx.cleanup());

describe("paid-online alert in settleOrder", () => {
  it("alerts the owner once on the first verify, not on a repeat", async () => {
    const o = await pendingOrder();
    expect(await settleOrder(o, cfg, ["u1"])).toBe("paid");
    await vi.waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(notify.mock.calls[0][0].subject).toMatch(new RegExp(`^Paid online ${o.id} — `));
    expect(notify.mock.calls[0][0].text).toContain("REF1");
    expect(tg).toHaveBeenCalledTimes(1);
    const again = (await ctx.store.getOrder(o.id))!;
    expect(await settleOrder(again, cfg, ["u1"])).toBe("paid");
    await new Promise((r) => setTimeout(r, 30));
    expect(notify).toHaveBeenCalledTimes(1);
  });
  it("does not alert when another settle already moved it (race)", async () => {
    const o = await pendingOrder();
    vi.spyOn(ctx.store, "setPayment").mockResolvedValue(false);
    expect(await settleOrder(o, cfg, ["u1"])).toBe("paid");
    await new Promise((r) => setTimeout(r, 30));
    expect(notify).not.toHaveBeenCalled();
    expect(tg).not.toHaveBeenCalled();
  });
  it("a failing notify never breaks the settle", async () => {
    notify.mockRejectedValueOnce(new Error("x"));
    const o = await pendingOrder();
    await expect(settleOrder(o, cfg, ["u1"])).resolves.toBe("paid");
  });
});

describe("buildPaidOnlineAlert", () => {
  const base = { id: "MFF-20261224-0001", name: "Sita", phone: "+9779812345678", items: [], subtotal: 100, deliveryQuote: undefined } as never;
  it("marks test mode and omits a missing ref", () => {
    const t = buildPaidOnlineAlert(base, { refId: "", test: true });
    expect(t).toContain("✅ Paid online");
    expect(t).toContain("TEST, not real money");
    expect(t).not.toMatch(/ref/i);
    expect(buildPaidOnlineAlert(base, { refId: "R9" })).toContain("eSewa ref: R9");
  });
});
