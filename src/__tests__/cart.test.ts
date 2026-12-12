import { beforeEach, describe, expect, it } from "vitest";
import { cartStore, type CartLine } from "@/cart/cartStore";
import { reprice } from "@/cart/reprice";
import { makeProduct } from "./fixtures";

const line = (over: Partial<CartLine> = {}): CartLine => ({
  productId: "p1", slug: "rose", optionKey: "pot-small", qty: 1, unitPrice: 100, ...over,
});

describe("cartStore", () => {
  beforeEach(() => localStorage.clear());
  it("merges same product+option", () => {
    const l = cartStore.add(cartStore.add([], line()), line());
    expect(l).toHaveLength(1);
    expect(l[0].qty).toBe(2);
    expect(cartStore.count(l)).toBe(2);
  });
  it("keeps different options separate; setQty clamps; remove works", () => {
    let l = cartStore.add([], line());
    l = cartStore.add(l, line({ optionKey: "pot-big" }));
    expect(l).toHaveLength(2);
    expect(cartStore.setQty(l, "p1", "pot-big", 500)[1].qty).toBe(99);
    expect(cartStore.setQty(l, "p1", "pot-big", 0)[1].qty).toBe(1);
    expect(cartStore.remove(l, "p1", "pot-big")).toHaveLength(1);
  });
  it("round-trips through localStorage", () => {
    cartStore.save([line({ qty: 3 })]);
    expect(cartStore.load()).toEqual([line({ qty: 3 })]);
  });
  it("corrupt or other-version storage gives []", () => {
    localStorage.setItem("mff-cart", "{not json");
    expect(cartStore.load()).toEqual([]);
    localStorage.setItem("mff-cart", JSON.stringify({ v: 2, lines: [line()] }));
    expect(cartStore.load()).toEqual([]);
  });
  it("load returns [] when window is unavailable", () => {
    const w = globalThis.window;
    // @ts-expect-error simulate SSR
    delete globalThis.window;
    try {
      expect(cartStore.load()).toEqual([]);
      expect(() => cartStore.save([line()])).not.toThrow();
    } finally {
      globalThis.window = w;
    }
  });
});

describe("reprice", () => {
  it("flags price change and updates", () => {
    const p = makeProduct();
    const r = reprice([line({ unitPrice: 90, qty: 2 })], [p]);
    expect(r.lines[0].unitPrice).toBe(100);
    expect(r.notices).toEqual([{ productId: "p1", optionKey: "pot-small", kind: "price" }]);
    expect(r.subtotal).toBe(200);
  });
  it("drops out-of-stock option with notice", () => {
    const p = makeProduct();
    p.options[0].inStock = false;
    const r = reprice([line(), line({ optionKey: "pot-big" })], [p]);
    expect(r.lines.map((l) => l.optionKey)).toEqual(["pot-big"]);
    expect(r.notices).toEqual([{ productId: "p1", optionKey: "pot-small", kind: "out-of-stock" }]);
  });
  it("drops out-of-stock product, missing option, and missing product", () => {
    expect(reprice([line()], [makeProduct({ inStock: false })]).notices[0].kind).toBe("out-of-stock");
    expect(reprice([line({ optionKey: "nope" })], [makeProduct()]).notices[0].kind).toBe("out-of-stock");
    const r = reprice([line()], []);
    expect(r.notices[0].kind).toBe("removed");
    expect(r.lines).toEqual([]);
    expect(r.subtotal).toBe(0);
  });
  it("no notices when unchanged", () => {
    expect(reprice([line()], [makeProduct()]).notices).toEqual([]);
  });
});
