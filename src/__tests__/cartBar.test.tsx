import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import type { Product } from "@/data/types";

const nav = vi.hoisted(() => ({ path: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { ShopProviders } from "@/components/ShopProviders";
import { ProductCard } from "@/components/ProductCard";
import { CartBadge } from "@/components/CartBadge";
import { CartDrawer } from "@/components/CartDrawer";
import { CartBar } from "@/components/CartBar";
import { addOpensDrawer, cartBarVisible, isCartPage } from "@/cart/cartBar";

const options = [
  { key: "pot-small", label: { en: "Small pot", ne: "सानो गमला" }, price: 2520, inStock: true },
  { key: "bag-small", label: { en: "Small grow bag", ne: "सानो प्लास्टिक झोला" }, price: 1400, inStock: true },
];
const monstera = makeProduct({ id: "monstera-deliciosa", slug: "monstera-deliciosa", name: "Monstera Deliciosa", localName: "मोन्स्टेरा", options });
const rose = makeProduct({ id: "rose", slug: "rose", name: "Rose", localName: "गुलाफ", options: options.map((o) => ({ ...o, price: 300 })) });

function Shell({ products = [monstera, rose], lang = "en" as const }: { products?: Product[]; lang?: "en" | "ne" }) {
  return (
    <ShopProviders lang={lang} catalog={toCatalog(products)}>
      <CartBadge lang={lang} />
      {products.map((p) => (
        <ProductCard key={p.id} product={p} lang={lang} />
      ))}
      <CartDrawer lang={lang} />
      <CartBar lang={lang} />
    </ShopProviders>
  );
}

const addButtons = () => screen.getAllByRole("button", { name: /add to cart/i });
const bar = () => screen.queryByRole("region", { name: "Cart summary" });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  nav.path = "/";
});

describe("cart bar rules", () => {
  it("the first add opens the drawer; once dismissed, adds go to the bar", () => {
    expect(addOpensDrawer(false)).toBe(true);
    expect(addOpensDrawer(true)).toBe(false);
    expect(addOpensDrawer(false, false)).toBe(false);
  });

  it("shows only with items, with the drawer closed, off the cart and checkout pages", () => {
    const base = { ready: true, count: 2, drawerOpen: false, pathname: "/shop" };
    expect(cartBarVisible(base)).toBe(true);
    expect(cartBarVisible({ ...base, count: 0 })).toBe(false);
    expect(cartBarVisible({ ...base, drawerOpen: true })).toBe(false);
    expect(cartBarVisible({ ...base, ready: false })).toBe(false);
    for (const p of ["/cart", "/checkout", "/ne/cart", "/ne/checkout", "/checkout/"]) expect(cartBarVisible({ ...base, pathname: p })).toBe(false);
    expect(isCartPage("/ne/plants/cartwheel")).toBe(false);
    expect(isCartPage(null)).toBe(false);
  });
});

describe("cart bar", () => {
  it("add → close → bar; next add updates the bar without opening the drawer; View cart reopens", async () => {
    const user = userEvent.setup();
    render(<Shell />);
    expect(bar()).toBeNull();
    await user.click(addButtons()[0]);
    await screen.findByRole("dialog", { name: "Your cart" });
    expect(bar()).toBeNull(); // hidden while the drawer is open

    await user.click(screen.getByRole("button", { name: "Close cart" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(sessionStorage.getItem("mff-cart-dismissed")).toBe("1");
    const b = bar()!;
    expect(within(b).getByText("1 item")).toBeInTheDocument();
    expect(within(b).getByText("Rs. 1,400")).toBeInTheDocument();
    expect(within(b).getByRole("link", { name: "Checkout" })).toHaveAttribute("href", "/checkout");

    await user.click(addButtons()[1]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(bar()!).getByText("2 items")).toBeInTheDocument();
    expect(within(bar()!).getByText("Rs. 1,700")).toBeInTheDocument();
    expect(within(bar()!).getByText("+ Rose added.")).toBeInTheDocument();
    expect(screen.getByTestId("cart-live")).toHaveTextContent("+ Rose added. 2 items, Rs. 1,700");

    await user.click(within(bar()!).getByRole("button", { name: "View cart" }));
    const dialog = await screen.findByRole("dialog", { name: "Your cart" });
    expect(within(dialog).getByText("Rose")).toBeInTheDocument();
    expect(bar()).toBeNull();
  });

  it("remembers the dismissal for the session", async () => {
    sessionStorage.setItem("mff-cart-dismissed", "1");
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(addButtons()[0]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("cart-live")).toHaveTextContent("+ Monstera Deliciosa added.");
  });

  it("closing by Escape or the backdrop counts as dismissing too", async () => {
    const user = userEvent.setup();
    const { container } = render(<Shell />);
    await user.click(addButtons()[0]);
    await screen.findByRole("dialog");
    await user.click(container.querySelector(".mff-drawer-backdrop")!);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bar()).not.toBeNull();
  });

  it("minimises to a pill and expands again", async () => {
    sessionStorage.setItem("mff-cart-dismissed", "1");
    const user = userEvent.setup();
    render(<Shell />);
    await user.click(addButtons()[0]);
    await user.click(within(bar()!).getByRole("button", { name: "Minimise cart summary" }));
    expect(within(bar()!).queryByRole("link", { name: "Checkout" })).toBeNull();
    expect(sessionStorage.getItem("mff-cart-bar-min")).toBe("1");
    await user.click(within(bar()!).getByRole("button", { name: /Show cart summary/ }));
    expect(within(bar()!).getByRole("link", { name: "Checkout" })).toBeInTheDocument();
  });

  it("hides when the cart is emptied, and on /checkout", async () => {
    sessionStorage.setItem("mff-cart-dismissed", "1");
    const user = userEvent.setup();
    const { unmount } = render(<Shell />);
    await user.click(addButtons()[0]);
    expect(bar()).not.toBeNull();
    await user.click(within(bar()!).getByRole("button", { name: "View cart" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /remove/i }));
    await user.click(within(dialog).getByRole("button", { name: "Close cart" }));
    expect(bar()).toBeNull();
    unmount();

    localStorage.setItem("mff-cart", JSON.stringify({ v: 1, lines: [{ productId: "rose", slug: "rose", optionKey: "bag-small", qty: 1, unitPrice: 300 }] }));
    nav.path = "/checkout";
    render(<Shell />);
    await act(async () => {});
    expect(bar()).toBeNull();
  });

  it("is in Nepali on /ne", async () => {
    sessionStorage.setItem("mff-cart-dismissed", "1");
    nav.path = "/ne";
    const user = userEvent.setup();
    render(<Shell lang="ne" />);
    await user.click(screen.getAllByRole("button", { name: /कार्टमा हाल्नुहोस्/ })[0]);
    const b = screen.getByRole("region", { name: "कार्टको सारांश" });
    expect(within(b).getByText("रु. १,४००")).toBeInTheDocument();
    expect(within(b).getByRole("link", { name: "चेकआउट" })).toHaveAttribute("href", "/ne/checkout");
  });
});
