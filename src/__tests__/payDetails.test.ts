import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as placeOrder } from "@/app/api/orders/route";
import { POST as esewaStart } from "@/app/api/payments/esewa/start/route";
import { manualPaymentsSchema, settingsSchema } from "@/data/schemas";
import { defaultSettings } from "@/data/helpers";
import type { ManualPayments } from "@/data/types";
import { checkoutModes, defaultManualPayments, manualPayFor, withPaymentDefaults } from "@/lib/paymentMode";
import { isOnlineOrder } from "@/lib/paymentState";
import { isOwnUploadUrl } from "@/lib/uploadUrl";
import { orderMessage } from "@/lib/orderMessage";
import { sendTelegram } from "@/lib/telegram";
import { enableManualEsewa, post, setupStore, tomorrowNepal } from "./api.helpers";

vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));

const filled = (): ManualPayments => ({
  bank: { show: true, bankName: "Nabil Bank", accountName: "Plant House", accountNumber: "0123456789", branch: "Pokhara", qrUrl: "/uploads/qr-bank-1-960.webp" },
  esewa: { show: true, id: "9800000000", name: "Parash G", qrUrl: "/uploads/qr-esewa-1-960.webp" },
});

describe("manualPaymentsSchema", () => {
  it("accepts the defaults (everything optional, hidden)", () => {
    expect(manualPaymentsSchema.safeParse(defaultManualPayments()).success).toBe(true);
    expect(settingsSchema.safeParse({ ...defaultSettings(), faq: [], testimonials: [] }).success).toBe(true);
  });
  it("defaults are hidden and empty", () => {
    const d = defaultManualPayments();
    expect([d.bank.show, d.esewa.show]).toEqual([false, false]);
  });
  it("accepts a filled block with our own QR upload", () => {
    expect(manualPaymentsSchema.safeParse(filled()).success).toBe(true);
  });
  it("rejects markup and over-long text", () => {
    const p = filled();
    p.bank.accountName = "<script>alert(1)</script>";
    expect(manualPaymentsSchema.safeParse(p).success).toBe(false);
    const q = filled();
    q.esewa.id = "9".repeat(41);
    expect(manualPaymentsSchema.safeParse(q).success).toBe(false);
  });
  it("rejects a QR url that is not one of our uploads", () => {
    for (const bad of ["https://evil.example/qr.png", "//evil.example/uploads/a.png", "/uploads/../secret.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "/uploads/a/b.png"]) {
      const p = filled();
      p.bank.qrUrl = bad;
      expect(manualPaymentsSchema.safeParse(p).success, bad).toBe(false);
    }
  });
  it("accepts the Supabase public URL only for the configured project", () => {
    vi.stubEnv("SUPABASE_URL", "https://abc.supabase.co");
    expect(isOwnUploadUrl("https://abc.supabase.co/storage/v1/object/public/products/qr-1-960.webp")).toBe(true);
    expect(isOwnUploadUrl("https://other.supabase.co/storage/v1/object/public/products/qr-1-960.webp")).toBe(false);
    expect(isOwnUploadUrl("https://abc.supabase.co/storage/v1/object/public/products/../x.webp")).toBe(false);
    vi.unstubAllEnvs();
    expect(isOwnUploadUrl("https://abc.supabase.co/storage/v1/object/public/products/qr-1-960.webp")).toBe(false);
  });
});

describe("manualPayFor: which block shows", () => {
  it("shows bank rows in order with copy on the account number, and the QR", () => {
    const b = manualPayFor("Bank Transfer", filled())!;
    expect(b.rows.map((r) => r.key)).toEqual(["bankName", "accountName", "accountNumber", "branch"]);
    expect(b.rows.find((r) => r.copy)?.key).toBe("accountNumber");
    expect(b.qrUrl).toBe("/uploads/qr-bank-1-960.webp");
  });
  it("hides when the switch is off or the key field is empty", () => {
    const p = filled();
    expect(manualPayFor("Khalti", p)).toBeNull(); // legacy method: no block
    p.bank.accountNumber = "  ";
    expect(manualPayFor("Bank Transfer", p)).toBeNull();
    p.esewa.id = "";
    expect(manualPayFor("eSewa", p)).toBeNull();
    expect(manualPayFor("Bank Transfer", undefined)).toBeNull();
    expect(manualPayFor("Cash on Delivery", filled())).toBeNull();
  });
  it("drops a QR url that is not ours even if it got into storage", () => {
    const p = filled();
    p.esewa.qrUrl = "https://evil.example/q.png";
    expect(manualPayFor("eSewa", p)!.qrUrl).toBeUndefined();
  });
  it("never falls back to another field (e.g. the shop phone) for the eSewa ID", () => {
    const p = filled();
    p.esewa.id = "";
    expect(manualPayFor("eSewa", p)).toBeNull();
  });
  it("tolerates an older stored row with missing blocks", () => {
    expect(withPaymentDefaults({ bank: { show: true, accountNumber: "1" } as never }).esewa.show).toBe(false);
  });
});

describe("checkoutModes", () => {
  it("online beats manual; manual needs details; else whatsapp", () => {
    expect(checkoutModes({ esewa: true }, filled())).toEqual({
      "Cash on Delivery": "cod",
      eSewa: "online",
    });
    expect(checkoutModes({ esewa: false }, filled()).eSewa).toBe("manual");
    expect(checkoutModes({ esewa: false }, defaultManualPayments())).toEqual({ "Cash on Delivery": "cod", eSewa: "whatsapp" });
  });
});

describe("isOnlineOrder", () => {
  it("is decided by gateway state, not by the method", () => {
    expect(isOnlineOrder({ payment: "eSewa" })).toBe(false);
    expect(isOnlineOrder({ payment: "eSewa", paymentStatus: "pending" })).toBe(true);
    expect(isOnlineOrder({ payment: "eSewa", esewa: { env: "test", attempts: 1, uuids: [] } as never })).toBe(true);
    expect(isOnlineOrder({ payment: "Bank Transfer" })).toBe(false);
  });
});

describe("orders route: unconfigured eSewa is a manual orders", () => {
  let ctx: Awaited<ReturnType<typeof setupStore>>;
  const body = (payment: string) => ({
    lines: [{ productId: "p1", slug: "rose", optionKey: "pot-big", qty: 2, unitPrice: 100 }],
    customer: { name: "Sita Rai", phone: "9812345678", email: "", address: "Chauthe", area: "Pokhara", deliveryDate: tomorrowNepal(), payment, notes: "" },
    lang: "en",
    hp: "",
    elapsedMs: 10_000,
  });
  beforeEach(async () => {
    vi.stubEnv("ESEWA_ENV", "live"); // live without keys => getEsewaConfig() null
    vi.stubEnv("ESEWA_PRODUCT_CODE", "");
    vi.stubEnv("ESEWA_SECRET_KEY", "");
    ctx = await setupStore();
    vi.mocked(sendTelegram).mockResolvedValue({ ok: true });
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    await ctx.cleanup();
  });

  it("eSewa (with our QR/ID set up): saved with no payment state and no unavailable flag", async () => {
    await enableManualEsewa(ctx.store);
    const method = "eSewa";
    const res = await placeOrder(post("/api/orders", body(method), `1.1.1.${method.length}`));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.esewaUnavailable).toBeUndefined();
    expect(j.esewa).toBeUndefined();
    const saved = (await ctx.store.getOrder(j.id))!;
    expect(saved.payment).toBe(method);
    expect(isOnlineOrder(saved)).toBe(false);
  });

  it("Bank Transfer is no longer accepted for a new order (422), but a legacy one still reads back", async () => {
    const res = await placeOrder(post("/api/orders", body("Bank Transfer"), "2.2.2.2"));
    expect(res.status).toBe(422);
    expect(await ctx.store.listOrders()).toHaveLength(0);
    const legacy = await ctx.store.createOrder(
      { name: "A", phone: "+9779812345678", address: "x", area: "Pokhara", deliveryDate: "2026-12-20", payment: "Bank Transfer", items: [], subtotal: 100, delivery: "by-distance", status: "new", telegramSent: false, lang: "en" },
      new Date(),
    );
    expect((await ctx.store.getOrder(legacy.id))!.payment).toBe("Bank Transfer");
  });

  it("the Telegram/admin order message never contains our payment details", async () => {
    await enableManualEsewa(ctx.store);
    const s = await ctx.store.getSettings();
    await ctx.store.saveSettings({ ...s, payments: filled() });
    const j = await (await placeOrder(post("/api/orders", body("eSewa"), "2.2.2.3"))).json();
    const sent = vi.mocked(sendTelegram).mock.calls.at(-1)![0];
    expect(sent).toContain(j.id);
    for (const secret of ["0123456789", "Nabil Bank", "9800000000", "Plant House\n"]) expect(sent).not.toContain(secret);
  });

  it("a manual eSewa order can never be pushed online later, even once keys appear", async () => {
    const j = await (await placeOrder(post("/api/orders", body("eSewa"), "3.3.3.3"))).json();
    vi.stubEnv("ESEWA_ENV", "test"); // sandbox config now exists
    const res = await esewaStart(post("/api/payments/esewa/start", { orderId: j.id }, "3.3.3.4"));
    expect(res.status).toBe(404);
  });

  it("Khalti is no longer accepted for a new order: 422 on payment, nothing saved", async () => {
    const res = await placeOrder(post("/api/orders", body("Khalti"), "4.4.4.4"));
    expect(res.status).toBe(422);
    expect((await res.json()).errors).toHaveProperty("payment");
    expect(await ctx.store.listOrders()).toHaveLength(0);
  });

  it("orderMessage for other methods is unchanged", () => {
    const m = orderMessage({ id: "MFF-1", name: "A", phone: "+977", address: "x", area: "Pokhara", deliveryDate: "2026-12-20", payment: "Cash on Delivery", items: [], subtotal: 0, delivery: "by-distance", lang: "en" }, "en");
    expect(m).toContain("💳 Payment: Cash on Delivery\n");
  });
});
