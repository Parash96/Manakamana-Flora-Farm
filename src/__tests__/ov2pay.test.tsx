import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Order } from "@/data/types";
import { defaultSettings } from "@/data/helpers";
import { CHECKOUT_PAYMENT_METHODS, PAYMENT_METHODS } from "@/data/types";
import { customerSchema } from "@/data/schemas";
import { orderMessage } from "@/lib/orderMessage";
import { toOrderView } from "@/lib/orderView";
import { orderTotal } from "@/lib/orderTotal";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { GET as qr } from "@/app/api/esewa-qr/route";
import { enableManualEsewa, setupStore } from "./api.helpers";

vi.mock("@/app/admin/actions", () => ({ saveSettings: vi.fn().mockResolvedValue({ ok: true }), sendTestAlert: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/" }));

const order = (over: Partial<Order> = {}): Order => ({
  id: "MFF-20261221-0042",
  name: "Sita Gurung",
  phone: "+9779801234567",
  address: "Secret lane 7, Lakeside",
  area: "Pokhara",
  deliveryDate: "2026-12-23",
  payment: "Cash on Delivery",
  items: [{ productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 800, qty: 2, lineTotal: 1600 }],
  subtotal: 1600,
  delivery: "by-distance",
  status: "new",
  telegramSent: false,
  createdAt: "2026-12-21T05:00:00.000Z",
  lang: "en",
  ...over,
});
const quote = { fee: 200, vehicle: "car" as const, reason: "Car: 2 big pots", distanceKm: 3.4, lat: 28.2123, lng: 83.9876, routed: true };

describe("payment methods", () => {
  it("checkout offers Cash on Delivery and eSewa only; Bank Transfer and Khalti stay valid for old orders", () => {
    expect([...CHECKOUT_PAYMENT_METHODS]).toEqual(["Cash on Delivery", "eSewa"]);
    expect(PAYMENT_METHODS).toEqual(expect.arrayContaining(["Bank Transfer", "Khalti"]));
    const c = { name: "Sita", phone: "9812345678", address: "x", area: "Pokhara", deliveryDate: "2999-01-01", notes: "" };
    expect(customerSchema(new Date()).safeParse({ ...c, payment: "Bank Transfer" }).success).toBe(false);
    expect(customerSchema(new Date()).safeParse({ ...c, payment: "eSewa" }).success).toBe(true);
  });
});

describe("order view (public order page)", () => {
  it("carries no customer name, phone, address or pin", () => {
    const v = JSON.stringify(toOrderView(order({ deliveryQuote: quote })));
    for (const secret of ["Sita", "9801234567", "Secret lane", "28.2123", "83.9876"]) expect(v).not.toContain(secret);
    expect(v).toContain("Car: 2 big pots");
  });
  it.each(["Bank Transfer", "Khalti"] as const)("a legacy %s order without delivery fields renders with total = subtotal", (payment) => {
    const o = order({ payment });
    expect(orderTotal(o)).toBe(1600);
    render(<OrderThanks lang="en" id={o.id} manual="fallback" order={toOrderView(o)} />);
    expect(screen.getByTestId("order-total")).toHaveTextContent("Rs. 1,600");
    expect(screen.getByTestId("order-number")).toHaveTextContent(o.id);
    expect(screen.queryByTestId("order-delivery")).toBeNull();
  });
  it("shows delivery vehicle, km and fee when present, and the total includes it", () => {
    render(<OrderThanks lang="ne" id="MFF-20261221-0042" order={toOrderView(order({ deliveryQuote: quote }))} />);
    expect(screen.getByTestId("order-delivery")).toHaveTextContent("कार");
    expect(screen.getByTestId("order-total")).toHaveTextContent("१,८००");
  });
});

describe("orderMessage (Telegram + admin WhatsApp button)", () => {
  it("shows the delivery fee and total when a quote exists, otherwise the old wording", () => {
    const withQ = orderMessage(order({ deliveryQuote: quote }), "en");
    expect(withQ).toContain("Delivery: Rs. 200 (car, 3.4 km)");
    expect(withQ).toContain("*Total: Rs. 1,800*");
    const without = orderMessage(order(), "en");
    expect(without).toContain("Delivery: by distance (to be confirmed)");
    expect(without).toContain("*Total (plants): Rs. 1,600*");
  });
});

describe("admin Settings form", () => {
  it("has no bank block but still saves the stored bank data untouched", async () => {
    const { SettingsForm } = await import("@/app/admin/_components/SettingsForm");
    const { saveSettings } = await import("@/app/admin/actions");
    const s = defaultSettings();
    s.payments.bank = { show: true, bankName: "Nabil", accountName: "PH", accountNumber: "0123", branch: "", qrUrl: "" };
    render(<SettingsForm settings={s} telegramConfigured />);
    expect(screen.queryByText(/bank/i)).toBeNull();
    expect(screen.getByLabelText(/eSewa ID/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /save settings/i }));
    expect(vi.mocked(saveSettings).mock.calls[0][0].payments.bank).toMatchObject({ accountNumber: "0123" });
  });
});

describe("GET /api/esewa-qr", () => {
  let ctx: Awaited<ReturnType<typeof setupStore>>;
  beforeEach(async () => {
    ctx = await setupStore();
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await ctx.cleanup();
  });
  const req = () => new Request("http://localhost/api/esewa-qr");

  it("404 when no QR is configured", async () => {
    expect((await qr(req())).status).toBe(404);
  });
  it("streams the configured QR as a same-origin attachment", async () => {
    await enableManualEsewa(ctx.store);
    const f = vi.fn().mockResolvedValue(new Response("PNGDATA", { headers: { "content-type": "image/png" } }));
    vi.stubGlobal("fetch", f);
    const res = await qr(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toBe('attachment; filename="esewa-qr.png"');
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(await res.text()).toBe("PNGDATA");
    expect(String(f.mock.calls[0][0])).toBe("http://localhost/uploads/qr-esewa-1-960.webp");
  });
  it("404 when the upstream is not an image, or is down", async () => {
    await enableManualEsewa(ctx.store);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>", { headers: { "content-type": "text/html" } })));
    expect((await qr(req())).status).toBe(404);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect((await qr(req())).status).toBe(404);
  });
  it("never fetches an arbitrary URL put in settings", async () => {
    const s = await ctx.store.getSettings();
    await ctx.store.saveSettings({ ...s, payments: { ...s.payments, esewa: { show: true, id: "98", name: "", qrUrl: "https://evil.example/x.png" } } });
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect((await qr(req())).status).toBe(404);
    expect(f).not.toHaveBeenCalled();
  });
});
