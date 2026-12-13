import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import type { Product } from "@/data/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { ShopProviders } from "@/components/ShopProviders";
import { ProductCard } from "@/components/ProductCard";
import { CartBadge } from "@/components/CartBadge";
import { CartDrawer } from "@/components/CartDrawer";
import { useCart } from "@/cart/useCart";

const monstera = makeProduct({
  id: "monstera-deliciosa",
  slug: "monstera-deliciosa",
  name: "Monstera Deliciosa",
  localName: "मोन्स्टेरा",
  images: [{ url: "/img/products/monstera-deliciosa-960.webp", alt: "Monstera leaves" }],
  options: [
    { key: "pot-small", label: { en: "Small pot", ne: "सानो गमला" }, price: 2520, inStock: true },
    { key: "pot-big", label: { en: "Big pot", ne: "ठूलो गमला" }, price: 3640, inStock: false },
    { key: "bag-small", label: { en: "Small grow bag", ne: "सानो प्लास्टिक झोला" }, price: 1400, inStock: true },
    { key: "bag-big-7in", label: { en: "Big grow bag (7 inch)", ne: "ठूलो प्लास्टिक झोला (७ इन्च)" }, price: 1960, inStock: true },
  ],
});

function Shell({ products, lang = "en" as const }: { products: Product[]; lang?: "en" | "ne" }) {
  return (
    <ShopProviders lang={lang} catalog={toCatalog(products)}>
      <CartBadge lang={lang} />
      {products.map((p) => (
        <ProductCard key={p.id} product={p} lang={lang} />
      ))}
      <CartDrawer lang={lang} />
    </ShopProviders>
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear(); // "drawer dismissed" is per session
});

describe("product card", () => {
  it("defaults to the small grow bag and shows its price", () => {
    render(<Shell products={[monstera]} />);
    expect(screen.getByText("Rs. 1,400")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: /size/i })).toHaveValue("bag-small");
  });

  it("disables out-of-stock options with a label and updates the price on change", async () => {
    const user = userEvent.setup();
    render(<Shell products={[monstera]} />);
    const big = screen.getByRole("option", { name: "Big pot (out of stock)" }) as HTMLOptionElement;
    expect(big.disabled).toBe(true);
    await user.selectOptions(screen.getByRole("combobox", { name: /size/i }), "pot-small");
    expect(screen.getByText("Rs. 2,520")).toBeInTheDocument();
  });

  it("falls back to the first in-stock option when the small bag is out", () => {
    const p = makeProduct({
      options: monstera.options.map((o) => (o.key === "bag-small" ? { ...o, inStock: false } : o)),
    });
    render(<Shell products={[p]} />);
    expect(screen.getByRole("combobox", { name: /size/i })).toHaveValue("pot-small");
  });

  it("disables Add with 'Out of stock' when nothing is available", () => {
    render(<Shell products={[makeProduct({ inStock: false })]} />);
    const btn = screen.getByRole("button", { name: "Out of stock" });
    expect(btn).toBeDisabled();
  });

  it("links to the product page in the current language and shows both names", () => {
    render(<Shell products={[monstera]} lang="ne" />);
    const links = screen.getAllByRole("link").filter((a) => a.getAttribute("href") === "/ne/plants/monstera-deliciosa");
    expect(links.length).toBeGreaterThan(0);
    expect(screen.getByText("मोन्स्टेरा")).toBeInTheDocument();
    expect(screen.getByText("Monstera Deliciosa")).toBeInTheDocument();
    expect(screen.getByText("रु. १,४००")).toBeInTheDocument();
  });
});

describe("cart drawer", () => {
  it("adding from a card opens the drawer, the badge reads 1, and the panel opts out of Lenis", async () => {
    const user = userEvent.setup();
    render(<Shell products={[monstera]} />);
    await user.click(screen.getByRole("button", { name: /add to cart/i }));
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(screen.getByTestId("cart-count")).toHaveTextContent("1");
    expect(dialog.querySelector("[data-lenis-prevent]")).not.toBeNull();
    expect(within(dialog).getByText("Monstera Deliciosa")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Rs. 1,400").length).toBeGreaterThan(0);
  });

  it("shows the delivery-by-distance line and a checkout link", async () => {
    const user = userEvent.setup();
    render(<Shell products={[monstera]} />);
    await user.click(screen.getByRole("button", { name: /add to cart/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delivery charges apply according to distance — we'll confirm.")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Checkout" })).toHaveAttribute("href", "/checkout");
  });

  it("closes on Escape and returns focus to the opener", async () => {
    const user = userEvent.setup();
    render(<Shell products={[monstera]} />);
    const add = screen.getByRole("button", { name: /add to cart/i });
    await user.click(add);
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(add).toHaveFocus();
  });

  it("changes quantity and removes lines", async () => {
    const user = userEvent.setup();
    render(<Shell products={[monstera]} />);
    await user.click(screen.getByRole("button", { name: /add to cart/i }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /increase/i }));
    expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
    expect(within(dialog).getAllByText("Rs. 2,800").length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole("button", { name: /remove/i }));
    expect(within(dialog).getByText("Your cart is empty.")).toBeInTheDocument();
  });

  it("reprices a saved cart on load and shows notices", async () => {
    localStorage.setItem(
      "mff-cart",
      JSON.stringify({
        v: 1,
        lines: [
          { productId: "monstera-deliciosa", slug: "monstera-deliciosa", optionKey: "bag-small", qty: 1, unitPrice: 999 },
          { productId: "monstera-deliciosa", slug: "monstera-deliciosa", optionKey: "pot-big", qty: 1, unitPrice: 3640 },
        ],
      }),
    );
    let api: ReturnType<typeof useCart> | null = null;
    function Probe() {
      api = useCart();
      return null;
    }
    render(
      <ShopProviders lang="en" catalog={toCatalog([monstera])}>
        <Probe />
      </ShopProviders>,
    );
    await act(async () => {});
    expect(api!.lines).toHaveLength(1);
    expect(api!.subtotal).toBe(1400);
    expect(api!.notices.map((n) => n.kind).sort()).toEqual(["out-of-stock", "price"]);
  });
});
