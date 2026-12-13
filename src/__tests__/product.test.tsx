import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import { PLANT_OPTIONS, type Product } from "@/data/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/shop",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
const openChat = vi.fn();
vi.mock("@/chat/chatBus", () => ({ openChat: (d: unknown) => openChat(d), onOpenChat: () => () => {} }));

import { ShopProviders } from "@/components/ShopProviders";
import { ProductBuy } from "@/components/ProductBuy";
import { CategoryTabs } from "@/components/CategoryTabs";
import { CartDrawer } from "@/components/CartDrawer";
import { Gallery } from "@/components/Gallery";
import { useCart } from "@/cart/useCart";

const price = (n: number) => `Rs. ${n.toLocaleString("en-US")}`;
const base = makeProduct({
  id: "monstera",
  slug: "monstera",
  name: "Monstera",
  localName: "मोन्स्टेरा",
  options: PLANT_OPTIONS.map((o, i) => ({ key: o.key, label: o.label, price: [2520, 3640, 1400, 1960][i], inStock: o.key !== "pot-big" })),
});

function Shell({ product, children }: { product: Product; children?: React.ReactNode }) {
  return (
    <ShopProviders lang="en" catalog={toCatalog([product])}>
      <ProductBuy product={product} lang="en" />
      {children}
      <CartDrawer lang="en" />
    </ShopProviders>
  );
}

beforeEach(() => {
  localStorage.clear();
  openChat.mockClear();
});

describe("product page purchase panel", () => {
  it("renders the four options as radios, defaulting to the small grow bag", () => {
    render(<Shell product={base} />);
    const group = screen.getByRole("radiogroup");
    expect(within(group).getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("radio", { name: /Small grow bag/ })).toBeChecked();
    expect(screen.getByTestId("price")).toHaveTextContent(price(1400));
  });

  it("never tells customers a price is a reference price (spec §5: only admin flags it)", () => {
    render(<Shell product={{ ...base, priceIsReference: true }} />);
    expect(screen.queryByText(/reference price|सन्दर्भ/i)).not.toBeInTheDocument();
  });

  it("renders an option the owner marked out of stock as disabled and labelled", () => {
    render(<Shell product={base} />);
    const big = screen.getByRole("radio", { name: /Big pot.*\(out of stock\)/ });
    expect(big).toBeDisabled();
  });

  it("choosing an option updates the price", async () => {
    const user = userEvent.setup();
    render(<Shell product={base} />);
    await user.click(screen.getByRole("radio", { name: /Small pot/ }));
    expect(screen.getByTestId("price")).toHaveTextContent(price(2520));
  });

  it("limits quantity to 1-99", async () => {
    const user = userEvent.setup();
    render(<Shell product={base} />);
    const qty = screen.getByRole("textbox", { name: /quantity/i });
    expect(qty).toHaveValue("1");
    await user.click(screen.getByRole("button", { name: /decrease/i }));
    expect(qty).toHaveValue("1");
    await user.clear(qty);
    await user.type(qty, "150");
    expect(qty).toHaveValue("99");
    await user.click(screen.getByRole("button", { name: /increase/i }));
    expect(qty).toHaveValue("99");
  });

  it("adds the chosen option and quantity to the cart", async () => {
    const user = userEvent.setup();
    render(<Shell product={base} />);
    await user.click(screen.getByRole("button", { name: /increase/i }));
    await user.click(screen.getByRole("button", { name: "Add to cart" }));
    expect(screen.getByTestId("price")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("mff-cart")!).lines[0]).toMatchObject({ productId: "monstera", optionKey: "bag-small", qty: 2, unitPrice: 1400 });
  });

  it("'Ask about this plant' calls openChat with the product", async () => {
    const user = userEvent.setup();
    render(<Shell product={base} />);
    await user.click(screen.getByRole("button", { name: /ask about this plant/i }));
    expect(openChat).toHaveBeenCalledWith({ productId: "monstera", topic: "Monstera" });
  });

  it("fully out of stock: badge, Add disabled, Ask still enabled", () => {
    const p = makeProduct({ ...base, inStock: false });
    render(<Shell product={p} />);
    expect(screen.getByText("Out of stock", { selector: "[data-testid=stock]" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Out of stock" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /ask about this plant/i })).toBeEnabled();
  });

  it("all options off while the plant is on: Out of stock badge, no price, Add disabled, Ask enabled", () => {
    const p = makeProduct({ ...base, inStock: true, options: base.options.map((o) => ({ ...o, inStock: false })) });
    render(<Shell product={p} />);
    expect(screen.getByTestId("stock")).toHaveTextContent("Out of stock");
    expect(screen.queryByTestId("price")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Out of stock" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /ask about this plant/i })).toBeEnabled();
  });

  it("supplies show their own option labels", () => {
    const p = makeProduct({ category: "supplies", options: [{ key: "5kg", label: { en: "5 kg bag", ne: "५ केजी" }, price: 300, inStock: true }] });
    render(<Shell product={p} />);
    expect(screen.getByRole("radio", { name: /5 kg bag/ })).toBeChecked();
  });
});

describe("Review Focus 5: owner edits mid-session", () => {
  it("drops a cart line whose option was turned off and says so", async () => {
    localStorage.setItem(
      "mff-cart",
      JSON.stringify({ v: 1, lines: [{ productId: "monstera", slug: "monstera", optionKey: "pot-big", qty: 1, unitPrice: 3640 }] }),
    );
    let api: ReturnType<typeof useCart> | null = null;
    function Probe() {
      api = useCart();
      return null;
    }
    render(
      <Shell product={base}>
        <Probe />
      </Shell>,
    );
    await act(async () => {});
    expect(api!.lines).toHaveLength(0);
    expect(api!.notices.map((n) => n.kind)).toEqual(["out-of-stock"]);
    expect(JSON.parse(localStorage.getItem("mff-cart")!).lines).toHaveLength(0);
    await act(async () => api!.open());
    expect(within(screen.getByRole("dialog", { name: /your cart/i })).getByText(/Monstera.*Big pot.*out of stock and was removed/)).toBeInTheDocument();
  });
});

describe("category tabs", () => {
  it("the seasonal page has Winter and Summer tabs (plus All)", () => {
    render(<CategoryTabs lang="en" category="seasonal" active={null} />);
    const nav = screen.getByRole("navigation", { name: /seasonal/i });
    expect(within(nav).getByRole("link", { name: "Winter" })).toHaveAttribute("href", "/shop/seasonal?sub=winter");
    expect(within(nav).getByRole("link", { name: "Summer" })).toHaveAttribute("href", "/shop/seasonal?sub=summer");
    expect(within(nav).getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
  });
});

describe("gallery", () => {
  const imgs = [1, 2, 3].map((n) => ({ url: `/img/products/a${n}-960.webp`, alt: `photo ${n}` }));
  it("moves with arrow keys and opens/closes the zoom with Escape", async () => {
    const user = userEvent.setup();
    render(<Gallery images={imgs} name="A" lang="en" />);
    const region = screen.getByRole("group", { name: /gallery/i });
    region.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /photo 2 of 3/i })).toHaveAttribute("aria-current", "true");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("button", { name: /photo 3 of 3/i })).toHaveAttribute("aria-current", "true");
    await user.click(screen.getByRole("button", { name: /zoom/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("hides thumbnails with a single image", () => {
    render(<Gallery images={[imgs[0]]} name="A" lang="en" />);
    expect(screen.queryByRole("button", { name: /photo 1 of 1/i })).not.toBeInTheDocument();
  });
});
