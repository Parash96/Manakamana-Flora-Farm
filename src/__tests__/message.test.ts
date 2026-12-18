import { describe, expect, it } from "vitest";
import { leadAlert, orderAlert, orderMessage, tempOrderId, type DraftOrder } from "@/lib/orderMessage";
import { leadMessage, waUrl } from "@/lib/whatsapp";

const draft: DraftOrder = {
  id: "MFF-20261213-0001",
  name: "Sita Rai",
  phone: "9801234567",
  address: "Chauthe 5",
  area: "Pokhara",
  deliveryDate: "2026-12-20",
  payment: "Cash on Delivery",
  items: [
    { productId: "p1", name: "Rose", optionKey: "pot-small", optionLabel: "Small pot", unitPrice: 450, qty: 2, lineTotal: 900 },
    { productId: "p2", name: "Lemon", optionKey: "bag-small", optionLabel: "Small grow bag", unitPrice: 1250, qty: 1, lineTotal: 1250 },
  ],
  subtotal: 2150,
  delivery: "by-distance",
  lang: "en",
};

const BASE = `🌿 *New Order – Plant House Manakamana Nursery*
Order ID: MFF-20261213-0001
👤 Name: Sita Rai
📞 Phone: 9801234567
📍 Address: Chauthe 5, Area: Pokhara
📅 Delivery date: 2026-12-20
💳 Payment: Cash on Delivery
🛒 *Items:*
1. Rose (Small pot) × 2 – Rs. 900
2. Lemon (Small grow bag) × 1 – Rs. 1,250
Subtotal: Rs. 2,150
Delivery: by distance (to be confirmed)
*Total (plants): Rs. 2,150*`;

describe("orderMessage", () => {
  it("matches the exact layout", () => {
    expect(orderMessage(draft, "en")).toBe(BASE);
  });
  it("adds email, notes, temporary warning, Nepali language line", () => {
    const m = orderMessage({ ...draft, email: "a@b.com", notes: "Ring bell", lang: "ne" }, "ne", { temporary: true });
    expect(m).toBe(
      BASE.replace("Order ID: MFF-20261213-0001", "Order ID: MFF-20261213-0001\n⚠️ Not recorded online: please confirm by reply.")
        .replace("📞 Phone: 9801234567", "📞 Phone: 9801234567\n✉️ Email: a@b.com") +
        "\n📝 Notes: Ring bell\nLanguage: नेपाली",
    );
  });
  it("orderAlert appends admin link", () => {
    expect(orderAlert(draft, "https://x/admin")).toBe(`${BASE}\nAdmin: https://x/admin`);
    expect(orderAlert(draft)).toBe(BASE);
  });
});

describe("leads and whatsapp", () => {
  it("leadMessage variants", () => {
    expect(leadMessage({ name: "Ram", question: "Do you deliver?" })).toBe(
      "Hello Plant House Manakamana Nursery, I'm Ram. I'd like to inquire about: Do you deliver?.",
    );
    expect(leadMessage({ name: "Ram", productName: "Rose", question: "" })).toContain("about: Rose.");
    expect(leadMessage({ name: "Ram", productName: "Rose", question: "Price?" })).toContain("about: Rose — Price?.");
  });
  it("leadAlert includes wa.me link for mobile only", () => {
    const a = leadAlert({ name: "Ram", phone: "9801234567", productName: "Rose", question: "Price?" });
    expect(a).toContain("https://wa.me/9779801234567");
    expect(a).toContain("Rose");
    expect(leadAlert({ name: "Ram", phone: "014412345", question: "Hi" })).not.toContain("wa.me");
  });
  it("waUrl round-trips", () => {
    const text = "नमस्ते & #1 🌿\nline";
    const url = waUrl("9779801069699", text);
    expect(url.startsWith("https://wa.me/9779801069699?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1])).toBe(text);
  });
  it("tempOrderId format and Nepal date", () => {
    expect(tempOrderId(new Date())).toMatch(/^MFF-\d{8}-T[A-Z0-9]{4}$/);
    expect(tempOrderId(new Date("2026-12-13T19:00:00Z"), () => 0)).toBe("MFF-20261214-TAAAA");
    expect(tempOrderId(new Date(), () => 0.9999999)).toMatch(/T9999$/);
  });
});

describe("waUrl with lone surrogates", () => {
  it("does not throw and encodes a replacement character", async () => {
    const { waUrl } = await import("@/lib/whatsapp");
    expect(() => waUrl("9779812345678", "bad \ud83d emoji")).not.toThrow();
    expect(waUrl("9779812345678", "bad \ud83d emoji")).toContain("%EF%BF%BD");
  });
});

describe("telegram 4096-char limit", () => {
  const many = (n: number): DraftOrder => ({
    ...draft,
    items: Array.from({ length: n }, (_, i) => ({
      productId: `p${i}`, name: `Plant number ${i} with a fairly long display name`, optionKey: "pot-small",
      optionLabel: "Small pot", unitPrice: 450, qty: 2, lineTotal: 900,
    })),
  });
  it("a 50-line order stays under 4000 chars, says how many items were cut, keeps totals and admin link", () => {
    const full = orderMessage(many(50), "en");
    expect(full.length).toBeGreaterThan(4000);
    const a = orderAlert(many(50), "https://x/admin/orders");
    expect(a.length).toBeLessThan(4000);
    expect(a).toMatch(/…\+\d+ more items \(see admin\)/);
    expect(a).toContain("Total (plants)");
    expect(a.endsWith("Admin: https://x/admin/orders")).toBe(true);
  });
  it("a small order is untouched", () => {
    expect(orderAlert(draft)).toBe(BASE);
  });
  it("huge notes are cut with an ellipsis", () => {
    const a = orderAlert({ ...many(50), notes: "n".repeat(6000) }, "https://x/admin/orders");
    expect(a.length).toBeLessThan(4000);
    expect(a).toContain("…");
  });
  it("a huge lead question is cut under the limit and keeps the admin link", () => {
    const a = leadAlert({ name: "Ram", phone: "9801234567", question: "q".repeat(9000) }, "https://x/admin/leads");
    expect(a.length).toBeLessThan(4000);
    expect(a.endsWith("Admin: https://x/admin/leads")).toBe(true);
  });
});
