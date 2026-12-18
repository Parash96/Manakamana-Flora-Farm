import { describe, expect, it } from "vitest";
import { CHECKOUT_AREAS, ORDER_AREAS } from "@/data/types";
import { orderInputSchema } from "@/data/schemas";

const base = {
  name: "A",
  phone: "9812345678",
  address: "x",
  deliveryDate: "2027-01-01",
  payment: "Cash on Delivery",
  items: [{ productId: "p1", slug: "rose", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
  subtotal: 100,
  delivery: "by-distance",
  status: "new",
  telegramSent: false,
  lang: "en",
};

describe("order areas", () => {
  it("checkout offers Pokhara, Kaski and Other", () => {
    expect([...CHECKOUT_AREAS]).toEqual(["Pokhara", "Kaski", "Other"]);
  });
  it("old valley areas stay valid on stored orders", () => {
    for (const a of ["Kathmandu", "Lalitpur", "Bhaktapur", "Pokhara"]) {
      expect(ORDER_AREAS).toContain(a);
      const r = orderInputSchema.safeParse({ ...base, area: a });
      expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    }
    expect(orderInputSchema.safeParse({ ...base, area: "Mars" }).success).toBe(false);
  });
});
