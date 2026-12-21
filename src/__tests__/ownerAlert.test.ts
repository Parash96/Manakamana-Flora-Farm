import { describe, expect, it, vi } from "vitest";
import type { Order } from "@/data/types";
import { buildOwnerAlert, sendOwnerAlert } from "@/lib/ownerAlert";

const base = (over: Partial<Order> = {}): Order => ({
  id: "MFF-20261221-0007",
  name: "Sita Gurung",
  phone: "9801234567",
  address: "Lakeside, near the boat stand",
  area: "Pokhara",
  deliveryDate: "2026-12-23",
  payment: "eSewa",
  items: [
    { productId: "p1", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 800, qty: 2, lineTotal: 1600 },
    { productId: "p2", name: "Tulsi", optionKey: "bag-small", optionLabel: "Small bag", unitPrice: 150, qty: 1, lineTotal: 150 },
  ],
  subtotal: 1750,
  delivery: "by-distance",
  status: "new",
  telegramSent: false,
  createdAt: "2026-12-21T05:00:00.000Z",
  lang: "en",
  ...over,
});
const quote = { fee: 200, vehicle: "car" as const, reason: "Car: 2 big pots", distanceKm: 3.4, lat: 28.21, lng: 83.99, routed: true };

describe("buildOwnerAlert", () => {
  it("has order number, name, plain +977 phone (not tel:), wa.me link, address, items, payment", () => {
    const m = buildOwnerAlert(base());
    expect(m).toContain("MFF-20261221-0007");
    expect(m).toContain("Sita Gurung");
    expect(m).toContain("+9779801234567");
    expect(m).not.toContain("tel:");
    expect(m).toContain("https://wa.me/9779801234567");
    expect(m).toContain("Lakeside");
    expect(m).toContain("Rose (Big pot) × 2");
    expect(m).toContain("eSewa");
    expect(m).toContain("Rs. 1,750");
  });
  it("includes map link, vehicle+reason, fee and the total with delivery when a quote exists", () => {
    const m = buildOwnerAlert(base({ deliveryQuote: quote }));
    expect(m).toMatch(/google\.com\/maps\?q=28\.21,83\.99/);
    expect(m).toContain("Car: 2 big pots");
    expect(m).toContain("Rs. 200");
    expect(m).toContain("Rs. 1,950");
  });
  it("without a quote: no map, total = subtotal", () => {
    const m = buildOwnerAlert(base());
    expect(m).not.toContain("maps");
    expect(m).toContain("Rs. 1,750");
  });
  it("landline: shows the number, no wa.me link", () => {
    const m = buildOwnerAlert(base({ phone: "061-123456" }));
    expect(m).toContain("061-123456");
    expect(m).not.toContain("wa.me");
  });
  it("stays under 1000 chars with a huge address, notes and many items, and truncates the long text", () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ productId: `p${i}`, name: `Plant number ${i}`, optionKey: "k", optionLabel: "Medium pot", unitPrice: 100, qty: 1, lineTotal: 100 }));
    const m = buildOwnerAlert(base({ address: "A".repeat(300), notes: "N".repeat(500), items, deliveryQuote: quote, subtotal: 4000 }));
    expect(m.length).toBeLessThanOrEqual(1000);
    expect(m).not.toContain("A".repeat(200));
    expect(m).not.toContain("N".repeat(200));
    expect(m).toContain("MFF-20261221-0007");
    expect(m).toContain("Rs. 4,200");
  });
  it("never contains the apikey", () => {
    expect(buildOwnerAlert(base())).not.toMatch(/apikey/i);
  });
});

describe("sendOwnerAlert", () => {
  const env = { CALLMEBOT_PHONE: "+9779800000000", CALLMEBOT_APIKEY: "SECRETKEY" };
  it("is a no-op without config", async () => {
    const f = vi.fn();
    await sendOwnerAlert(base(), {}, f as never);
    await sendOwnerAlert(base(), { CALLMEBOT_PHONE: "+977" }, f as never);
    expect(f).not.toHaveBeenCalled();
  });
  it("GETs the CallMeBot URL with encoded phone/text/apikey", async () => {
    const f = vi.fn().mockResolvedValue(new Response("Message queued"));
    await sendOwnerAlert(base(), env, f as never);
    const url = new URL(f.mock.calls[0][0] as string);
    expect(url.origin + url.pathname).toBe("https://api.callmebot.com/whatsapp.php");
    expect(url.searchParams.get("phone")).toBe("+9779800000000");
    expect(url.searchParams.get("apikey")).toBe("SECRETKEY");
    expect(url.searchParams.get("text")).toContain("MFF-20261221-0007");
    expect(String(f.mock.calls[0][0])).toContain("phone=%2B9779800000000");
  });
  it("never throws and never logs the apikey, on network error or an error body with HTTP 200", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendOwnerAlert(base(), env, vi.fn().mockRejectedValue(new Error("https://x?apikey=SECRETKEY boom")) as never)).resolves.toBeUndefined();
    await expect(sendOwnerAlert(base(), env, vi.fn().mockResolvedValue(new Response("<html>APIKey is invalid</html>")) as never)).resolves.toBeUndefined();
    const logged = JSON.stringify(log.mock.calls);
    expect(log).toHaveBeenCalled();
    expect(logged).not.toContain("SECRETKEY");
    log.mockRestore();
  });
  it("aborts after 5 seconds", async () => {
    vi.useFakeTimers();
    const f = vi.fn((_u: string, init: RequestInit) => new Promise((_r, rej) => init.signal!.addEventListener("abort", () => rej(new Error("aborted")))));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const p = sendOwnerAlert(base(), env, f as never);
    await vi.advanceTimersByTimeAsync(5001);
    await expect(p).resolves.toBeUndefined();
    log.mockRestore();
    vi.useRealTimers();
  });
});
