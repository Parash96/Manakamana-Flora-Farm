import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import type { Order } from "@/data/types";

const nav = vi.hoisted(() => ({ path: "/admin/orders" }));
const session = vi.hoisted(() => ({ ok: true }));
vi.mock("@/app/admin/actions", () => ({
  toggleStock: vi.fn(async () => undefined),
  deleteProduct: vi.fn(async () => undefined),
  setOptionPrice: vi.fn(),
  setOrderStatus: vi.fn(async () => undefined),
  sessionActive: vi.fn(async () => true),
  logout: vi.fn(),
  retryTelegram: vi.fn(),
}));
vi.mock("@/app/admin/panelActions", () => ({
  openOrder: vi.fn(async () => undefined),
  setOrderPaid: vi.fn(async (_id: string, paid: boolean) => ({ ok: true as const, paid })),
  previewBulkPrices: vi.fn(),
  applyBulkPrices: vi.fn(),
}));
vi.mock("@/lib/adminSession", () => ({ hasAdminSession: async () => session.ok, requireAdmin: async () => undefined }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => nav.path,
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

import * as panel from "@/app/admin/panelActions";
import { AdminShell } from "@/app/admin/_components/AdminShell";
import { BulkRates } from "@/app/admin/_components/BulkRates";
import { OrdersList } from "@/app/admin/_components/OrdersList";
import { ProductsList } from "@/app/admin/_components/ProductsList";
import { RecentOrders } from "@/app/admin/_components/RecentOrders";
import OrdersPage from "@/app/admin/(panel)/orders/page";
import { __setStoreForTests, type DataStore } from "@/data/store";

const order = (over: Partial<Order> = {}): Order => ({
  id: "MFF-20261213-0001", name: "Hari", phone: "+9779801234567", address: "KTM", area: "Kathmandu",
  deliveryDate: "2027-01-01", payment: "Cash on Delivery",
  items: [{ productId: "rose", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 2, lineTotal: 200 }],
  subtotal: 200, delivery: "by-distance", status: "new", telegramSent: true, createdAt: "2026-12-13T05:00:00.000Z", lang: "en", ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  nav.path = "/admin/orders";
});
afterEach(() => {
  __setStoreForTests(undefined);
  session.ok = true;
});

describe("orders: new vs opened", () => {
  it("a never-opened new order is full strength with a New marker and shows its date and time", () => {
    render(<OrdersList orders={[order()]} />);
    const row = screen.getByRole("article", { name: "Order MFF-20261213-0001" });
    expect(row).toHaveAttribute("data-state", "new");
    expect(row.className).not.toMatch(/(^|\s)opacity-70/);
    expect(within(row).getByTestId("new-marker")).toHaveTextContent("New");
    // 05:00 UTC = 10:45 in Nepal
    expect(within(row).getByText("13 Dec, 10:45")).toBeInTheDocument();
  });

  it("an opened or processed order is translucent (and not marked New), but still shows its date", () => {
    render(
      <OrdersList
        orders={[
          order({ id: "SEEN", seenAt: "2026-12-13T06:00:00Z", createdAt: "2026-12-13T05:00:00Z" }),
          order({ id: "DONE", status: "delivered", createdAt: "2026-12-12T05:00:00Z" }),
        ]}
      />,
    );
    for (const id of ["SEEN", "DONE"]) {
      const row = screen.getByRole("article", { name: `Order ${id}` });
      expect(row).toHaveAttribute("data-state", "seen");
      expect(row.className).toMatch(/(^|\s)opacity-70(\s|$)/);
      expect(row.className).toMatch(/hover:opacity-100/);
      expect(row.className).toMatch(/focus-within:opacity-100/);
      expect(within(row).queryByTestId("new-marker")).not.toBeInTheDocument();
    }
    expect(screen.getByText("12 Dec, 10:45")).toBeInTheDocument();
  });

  it("opening a new order marks it seen once; closing it afterwards leaves it translucent", async () => {
    render(<OrdersList orders={[order()]} />);
    const row = screen.getByRole("article");
    const toggle = within(row).getByRole("button", { name: /MFF-20261213-0001/ });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(panel.openOrder).not.toHaveBeenCalled(); // rendering the list marks nothing
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel.openOrder).toHaveBeenCalledExactlyOnceWith("MFF-20261213-0001");
    expect(within(row).queryByTestId("new-marker")).not.toBeInTheDocument();
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(row.className).not.toMatch(/(^|\s)opacity-70/); // open = full strength
    await userEvent.click(toggle);
    await userEvent.click(toggle);
    expect(panel.openOrder).toHaveBeenCalledTimes(1);
    await userEvent.click(toggle); // close
    expect(row.className).toMatch(/(^|\s)opacity-70/);
  });

  it("opening an already seen order does not call the server", async () => {
    render(<OrdersList orders={[order({ seenAt: "2026-12-13T06:00:00Z" })]} />);
    await userEvent.click(screen.getByRole("button", { name: /MFF-20261213-0001/ }));
    expect(panel.openOrder).not.toHaveBeenCalled();
  });

  it("if saving seen fails the order stays New", async () => {
    vi.mocked(panel.openOrder).mockRejectedValueOnce(new Error("offline"));
    render(<OrdersList orders={[order()]} />);
    await userEvent.click(screen.getByRole("button", { name: /MFF-20261213-0001/ }));
    await waitFor(() => expect(screen.getByTestId("new-marker")).toBeInTheDocument());
  });

  it("keeps a payment badge slot visible on the collapsed row", () => {
    render(<OrdersList orders={[order({ payment: "eSewa", paymentStatus: "pending" })]} />);
    const slot = screen.getByRole("article").querySelector('[data-slot="payment-badge"]')!;
    expect(within(slot as HTMLElement).getByTestId("esewa-badge")).toHaveTextContent("Awaiting payment · eSewa");
  });

  it("groups history by Nepal day with a heading per day", () => {
    render(
      <OrdersList
        groupByDay
        orders={[
          order({ id: "C", createdAt: "2026-12-17T19:00:00Z" }), // 18 Dec 00:45 Nepal
          order({ id: "B", createdAt: "2026-12-17T17:00:00Z" }),
          order({ id: "A", createdAt: "2026-12-16T10:00:00Z" }),
        ]}
      />,
    );
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent?.replace(/\s+/g, " "))).toEqual([
      "Fri, 18 Dec 2026 · 1 order",
      "Thu, 17 Dec 2026 · 1 order",
      "Wed, 16 Dec 2026 · 1 order",
    ]);
  });
});

describe("dashboard recent orders", () => {
  it("lists the orders with date, New marker for unopened, translucent for the rest, links only", () => {
    render(<RecentOrders orders={[order({ id: "N" }), order({ id: "S", seenAt: "t", createdAt: "2026-12-12T05:00:00Z" })]} />);
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveAttribute("data-state", "new");
    expect(items[0]).toHaveTextContent("New");
    expect(items[1].className).toMatch(/opacity-70/);
    expect(items[1]).toHaveTextContent("12 Dec, 10:45");
    expect(panel.openOrder).not.toHaveBeenCalled();
  });
  it("says so when nothing came in", () => {
    render(<RecentOrders orders={[]} />);
    expect(screen.getByText("No orders in the last 7 days.")).toBeInTheDocument();
  });
});

describe("orders page", () => {
  const now = Date.now();
  const iso = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString();
  function stub() {
    const all = [order({ id: "D1", createdAt: iso(1) }), order({ id: "D5", createdAt: iso(5) }), order({ id: "D20", createdAt: iso(20) })];
    const listOrders = vi.fn(async () => all);
    __setStoreForTests({ listOrders } as unknown as DataStore);
    return listOrders;
  }
  async function show(sp: { view?: string; range?: string; pay?: string }) {
    render(await OrdersPage({ searchParams: Promise.resolve(sp) }));
  }
  const ids = () => screen.getAllByTestId("order-id").map((e) => e.textContent);

  it("asks the store for no more than the last 30 days", async () => {
    const listOrders = stub();
    await show({});
    const range = (listOrders.mock.calls[0] as unknown as [{ from: Date }])[0];
    const days = (Date.now() - range.from.getTime()) / 86_400_000;
    expect(days).toBeGreaterThan(29.99);
    expect(days).toBeLessThan(30.01);
  });
  it("shows the last 7 days by default", async () => {
    stub();
    await show({});
    expect(ids()).toEqual(["D1", "D5"]);
    expect(screen.getByRole("link", { name: "Recent orders" })).toHaveAttribute("aria-current", "page");
  });
  it("history 30d shows a month, grouped by day; 'today' narrows; junk ranges fall back to 7 days", async () => {
    stub();
    await show({ view: "history", range: "30d" });
    expect(ids()).toEqual(["D1", "D5", "D20"]);
    expect(screen.getByRole("link", { name: "30 days" })).toHaveAttribute("aria-current", "page");
  });
  it("junk range", async () => {
    stub();
    await show({ view: "history", range: "365d" });
    expect(ids()).toEqual(["D1", "D5"]);
    expect(screen.getByRole("link", { name: "7 days" })).toHaveAttribute("aria-current", "page");
  });
});

describe("ProductsList stock", () => {
  const rose = makeProduct({ id: "rose", slug: "rose", name: "Rose", stockQty: 12 });
  const fern = makeProduct({ id: "fern", slug: "fern", name: "Fern", stockQty: 0 });
  const tulip = makeProduct({ id: "tulip", slug: "tulip", name: "Tulip", inStock: false });
  const moss = makeProduct({ id: "moss", slug: "moss", name: "Moss" });

  it("shows counts per plant and flags what is out", () => {
    render(<ProductsList products={[rose, fern, tulip, moss]} />);
    const card = (n: string) => screen.getByRole("heading", { name: n }).closest("li")!;
    expect(within(card("Rose")).getByTestId("stock-count")).toHaveTextContent("12 in stock");
    expect(within(card("Rose")).queryByTestId("out-of-stock-badge")).not.toBeInTheDocument();
    expect(within(card("Fern")).getByTestId("stock-count")).toHaveTextContent("0 in stock");
    expect(within(card("Fern")).getByTestId("out-of-stock-badge")).toBeInTheDocument();
    expect(within(card("Tulip")).getByTestId("out-of-stock-badge")).toBeInTheDocument();
    expect(within(card("Moss")).getByText("Stock not counted")).toBeInTheDocument();
  });
  it("filters All / In stock / Out of stock with counts", async () => {
    render(<ProductsList products={[rose, fern, tulip, moss]} />);
    expect(screen.getByTestId("count-all")).toHaveTextContent("4");
    expect(screen.getByTestId("count-in")).toHaveTextContent("2");
    expect(screen.getByTestId("count-out")).toHaveTextContent("2");
    await userEvent.click(screen.getByRole("radio", { name: /^Out of stock/ }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Fern", "Tulip"]);
    await userEvent.click(screen.getByRole("radio", { name: /^In stock/ }));
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Rose", "Moss"]);
    await userEvent.click(screen.getByRole("radio", { name: /^All/ }));
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(4);
  });
  it("after an edit-page save, notes which plant was saved and anchors its row", () => {
    render(<ProductsList products={[rose, fern]} savedId="fern" />);
    expect(screen.getByTestId("saved-note")).toHaveTextContent("Saved Fern.");
    expect(screen.getByRole("heading", { name: "Fern" }).closest("li")).toHaveAttribute("id", "p-fern");
  });
  it("shows no saved note without a saved plant", () => {
    render(<ProductsList products={[rose]} />);
    expect(screen.queryByTestId("saved-note")).not.toBeInTheDocument();
  });
});

describe("BulkRates", () => {
  const opt = (key: string, en: string, price: number, ne = "") => ({ key, label: { en, ne }, price, inStock: true });
  const rose = makeProduct({ id: "rose", slug: "rose", name: "Rose", options: [opt("small", "Small", 100, "सानो"), opt("big", "Big", 300)] });
  const fern = makeProduct({ id: "fern", slug: "fern", name: "Fern", options: [opt("small", "Small", 100), opt("big", "Big", 450), opt("huge", "Huge", 0)] });
  const rows = [
    { productId: "rose", name: "Rose", optionKey: "small", optionLabel: "Small", oldPrice: 100, newPrice: 120 },
    { productId: "rose", name: "Rose", optionKey: "big", optionLabel: "Big", oldPrice: 300, newPrice: 400 },
    { productId: "fern", name: "Fern", optionKey: "small", optionLabel: "Small", oldPrice: 100, newPrice: 120 },
  ];
  const ok = { ok: true as const, rows, products: 2, matched: 2, fingerprint: "3:abc" };
  const open = async (list = [rose, fern]) => {
    render(<BulkRates products={list} />);
    await userEvent.click(screen.getByText(/change rates for a whole section/i));
  };

  it("lists every size of the section with a hint, inputs empty", async () => {
    await open();
    expect(screen.getByLabelText(/^Small/)).toHaveValue("");
    expect(screen.getByLabelText(/^Small/)).toHaveAttribute("placeholder", "100"); // all plants share one price
    expect(screen.getByLabelText(/^Big/)).toHaveAttribute("placeholder", "New price");
    expect(screen.getByText("2 plants · now Rs. 100")).toBeInTheDocument();
    expect(screen.getByText("2 plants · now Rs. 300–450")).toBeInTheDocument();
    expect(screen.getByText("1 plant · not priced yet")).toBeInTheDocument();
    expect(screen.getByText("सानो")).toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
  it("counts unpriced plants in the hint without letting Rs. 0 into the range", async () => {
    const zero = makeProduct({ id: "z", slug: "z", name: "Z", options: [opt("small", "Small", 0)] });
    await open([rose, zero]);
    expect(screen.getByText("2 plants · now Rs. 100 · 1 unpriced")).toBeInTheDocument();
  });
  it("Save previews all filled rows at once (empty rows left out), Confirm applies the same request with the fingerprint", async () => {
    vi.mocked(panel.previewBulkPrices).mockResolvedValue(ok);
    vi.mocked(panel.applyBulkPrices).mockResolvedValue({ ok: true, products: 2, prices: 3 });
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "120");
    await userEvent.type(screen.getByLabelText(/^Big/), "400");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(panel.previewBulkPrices).toHaveBeenCalledWith({ category: "perennials", subcategory: null, prices: { small: 120, big: 400 } });
    expect(panel.applyBulkPrices).not.toHaveBeenCalled();
    expect(await screen.findByText(/Change 2 sizes on 2 plants\?/)).toBeInTheDocument();
    const table = screen.getByRole("region", { name: "Old and new prices" });
    expect(table).toHaveTextContent("Rs. 300 → Rs. 400");
    await userEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(panel.applyBulkPrices).toHaveBeenCalledWith({ category: "perennials", subcategory: null, prices: { small: 120, big: 400 } }, "3:abc");
    expect(await screen.findByText("Saved: 3 prices changed on 2 plants.")).toBeInTheDocument();
    expect(screen.getByLabelText(/^Small/)).toHaveValue("");
    expect(refresh).toHaveBeenCalled();
  });
  it("non-digits are stripped as you type", async () => {
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "1a2.5");
    expect(screen.getByLabelText(/^Small/)).toHaveValue("125");
  });
  it("typing nothing makes no server call", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Type at least one new price");
    expect(panel.previewBulkPrices).not.toHaveBeenCalled();
  });
  it("0 or too high shows an error on that row and makes no server call", async () => {
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "0");
    await userEvent.type(screen.getByLabelText(/^Big/), "100001");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByLabelText(/^Small/)).toHaveAttribute("aria-invalid", "true");
    expect(panel.previewBulkPrices).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText(/^Small/));
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });
  it("typing again, changing the section or Cancel drops the preview; a section change clears the inputs", async () => {
    vi.mocked(panel.previewBulkPrices).mockResolvedValue(ok);
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "120");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("region", { name: "Preview" });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("region", { name: "Preview" });
    await userEvent.type(screen.getByLabelText(/^Big/), "5");
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Section"), "indoor");
    expect(screen.getByText("There are no plants in this section yet.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Section"), "perennials");
    expect(screen.getByLabelText(/^Small/)).toHaveValue("");
  });
  it("seasonal lists the union of both seasons; a season sends subcategory", async () => {
    vi.mocked(panel.previewBulkPrices).mockResolvedValue(ok);
    const w = makeProduct({ id: "w", slug: "w", name: "W", category: "seasonal", subcategory: "winter", options: [opt("a", "Alpha", 10)] });
    const s = makeProduct({ id: "s", slug: "s", name: "S", category: "seasonal", subcategory: "summer", options: [opt("b", "Beta", 20)] });
    await open([w, s]);
    await userEvent.selectOptions(screen.getByLabelText("Section"), "seasonal");
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
    await userEvent.selectOptions(screen.getByLabelText("Season"), "winter");
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    await userEvent.type(screen.getByLabelText(/^Alpha/), "15");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(panel.previewBulkPrices).toHaveBeenCalledWith({ category: "seasonal", subcategory: "winter", prices: { a: 15 } });
  });
  it("shows the key when two sizes share an English name; names by the first plant", async () => {
    const a = makeProduct({ id: "a", slug: "a", name: "A", options: [opt("pot-6", "Pot", 1), opt("pot-8", "Pot", 2)] });
    await open([a]);
    expect(screen.getByText("(pot-6)")).toBeInTheDocument();
    expect(screen.getByText("(pot-8)")).toBeInTheDocument();
  });
  it("shows a server refusal and a stale error without changing anything", async () => {
    vi.mocked(panel.previewBulkPrices).mockResolvedValue(ok);
    vi.mocked(panel.applyBulkPrices).mockResolvedValue({ ok: false, error: "Prices changed since you pressed Save. Check the new numbers and save again." });
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "120");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Prices changed since you pressed Save/);
    expect(screen.queryByRole("region", { name: "Preview" })).not.toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
  it("shows a preview error such as 'Nothing would change'", async () => {
    vi.mocked(panel.previewBulkPrices).mockResolvedValue({ ok: false, error: "Nothing would change: every price already matches" });
    await open();
    await userEvent.type(screen.getByLabelText(/^Small/), "100");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing would change");
  });
});

describe("AdminShell", () => {
  const shell = () =>
    render(
      <AdminShell brand="Test Nursery" unseen={3}>
        <p>page body</p>
      </AdminShell>,
    );

  it("has the menu on the left with an active item, the Orders badge, and the top bar with title, shop link and log out", () => {
    shell();
    const menu = screen.getByRole("navigation", { name: "Admin" });
    expect(within(menu).getAllByRole("link").map((l) => l.textContent)).toEqual(["Dashboard", "Orders3", "Products", "Customers", "Leads", "Settings"]);
    expect(within(menu).getByRole("link", { name: /^Orders/ })).toHaveAttribute("aria-current", "page");
    expect(within(menu).getByTestId("unseen-badge")).toHaveTextContent("3");
    expect(screen.getByText("Test Nursery")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View shop" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("button", { name: "Log out" })).toBeInTheDocument();
    expect(screen.getByText("page body")).toBeInTheDocument();
  });
  it("a product edit page keeps one h1 (the page's), the top bar shows the section", () => {
    nav.path = "/admin/products/rose";
    shell();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByText("Products", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Products/ })).toHaveAttribute("aria-current", "page");
  });
  it("phone drawer: opens as a modal dialog, Escape closes it and returns focus to the menu button", async () => {
    shell();
    const btn = screen.getByRole("button", { name: "Open menu" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(btn);
    const dialog = screen.getByRole("dialog", { name: "Admin menu" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("navigation", { name: "Admin menu" })).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Close menu" })).toHaveFocus());
    expect(document.documentElement).toHaveClass("mff-lock");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass("mff-lock");
    expect(btn).toHaveFocus();
  });
  it("the drawer closes when a link is chosen and when the backdrop is tapped", async () => {
    shell();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Leads" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    await userEvent.click(screen.getByRole("dialog").firstElementChild as HTMLElement);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("closes when the route changes", async () => {
    const view = shell();
    await userEvent.click(screen.getByRole("button", { name: "Open menu" }));
    nav.path = "/admin/products";
    await act(async () => {
      view.rerender(<AdminShell brand="Test Nursery" unseen={3}><p>page body</p></AdminShell>);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("payment status bar", () => {
  const rows = () => [
    order({ id: "PAID", payment: "eSewa", paymentStatus: "paid", esewa: { env: "live", uuids: ["u"], attempts: 1, refId: "R9", paidAt: "2026-12-13T06:30:00.000Z" }, createdAt: "2026-12-13T05:00:00.000Z" }),
    order({ id: "COD", createdAt: "2026-12-13T04:00:00.000Z" }),
    order({ id: "BANK", payment: "Bank Transfer", createdAt: "2026-12-13T03:00:00.000Z" }),
    order({ id: "GONE", status: "cancelled", createdAt: "2026-12-13T02:00:00.000Z" }),
    order({ id: "MAN", payment: "eSewa", createdAt: "2026-12-13T01:30:00.000Z" }),
  ];
  const pillOf = (id: string) => within(screen.getByRole("article", { name: `Order ${id}` })).getByTestId(/badge|payment-pill/);

  it("every order shows its state on the row, whatever the method", () => {
    render(<OrdersList orders={rows()} />);
    expect(pillOf("PAID")).toHaveTextContent("Paid · eSewa · 13 Dec, 12:15 · ref R9");
    expect(pillOf("COD")).toHaveTextContent("Pending · Cash on delivery");
    expect(pillOf("COD")).toHaveAttribute("data-pay", "pending");
    expect(pillOf("BANK")).toHaveTextContent("Pending · Bank transfer");
    expect(pillOf("GONE")).toHaveTextContent("Cancelled · not paid");
    expect(pillOf("MAN")).toHaveTextContent("Pending · eSewa (manual)");
  });

  it("Mark paid asks first, then calls the server and shows Paid · by owner", async () => {
    render(<OrdersList orders={rows()} />);
    const cod = screen.getByRole("article", { name: "Order COD" });
    expect(within(screen.getByRole("article", { name: "Order PAID" })).queryByRole("button", { name: "Mark paid" })).toBeNull();
    expect(within(screen.getByRole("article", { name: "Order GONE" })).queryByRole("button", { name: "Mark paid" })).toBeNull();
    await userEvent.click(within(cod).getByRole("button", { name: "Mark paid" }));
    expect(panel.setOrderPaid).not.toHaveBeenCalled();
    await userEvent.click(within(cod).getByRole("button", { name: "Yes, mark paid" }));
    expect(panel.setOrderPaid).toHaveBeenCalledWith("COD", true);
    await waitFor(() => expect(within(cod).getByTestId("payment-pill")).toHaveAttribute("data-source", "owner"));
    expect(within(cod).getByTestId("payment-pill")).toHaveTextContent(/^Paid · by owner · Cash on delivery/);
    expect(within(cod).queryByRole("button", { name: "Mark paid" })).toBeNull();
  });

  it("Cancel in the confirm changes nothing", async () => {
    render(<OrdersList orders={rows()} />);
    const cod = screen.getByRole("article", { name: "Order COD" });
    await userEvent.click(within(cod).getByRole("button", { name: "Mark paid" }));
    await userEvent.click(within(cod).getByRole("button", { name: "Cancel" }));
    expect(panel.setOrderPaid).not.toHaveBeenCalled();
    expect(within(cod).getByTestId("payment-pill")).toHaveTextContent("Pending");
  });

  it("an owner-marked order can be undone, after a confirm; a gateway-paid one has no undo", async () => {
    render(<OrdersList orders={[...rows(), order({ id: "MINE", manualPayment: { paidAt: "2026-12-13T06:30:00.000Z", by: "owner" }, createdAt: "2026-12-13T00:30:00.000Z" })]} />);
    const mine = screen.getByRole("article", { name: "Order MINE" });
    await userEvent.click(within(mine).getByRole("button", { name: /MINE/ }));
    await userEvent.click(within(mine).getByRole("button", { name: "Undo paid" }));
    expect(panel.setOrderPaid).not.toHaveBeenCalled();
    await userEvent.click(within(mine).getByRole("button", { name: "Yes, mark not paid" }));
    expect(panel.setOrderPaid).toHaveBeenCalledWith("MINE", false);
    await waitFor(() => expect(within(mine).getByTestId("payment-pill")).toHaveTextContent("Pending · Cash on delivery"));
    const paid = screen.getByRole("article", { name: "Order PAID" });
    await userEvent.click(within(paid).getByRole("button", { name: /PAID/ }));
    expect(within(paid).queryByRole("button", { name: "Undo paid" })).toBeNull();
  });

  it("shows the server's refusal and keeps the old state", async () => {
    vi.mocked(panel.setOrderPaid).mockResolvedValueOnce({ ok: false, error: "The customer just paid online, so nothing was changed." });
    render(<OrdersList orders={rows()} />);
    const cod = screen.getByRole("article", { name: "Order COD" });
    await userEvent.click(within(cod).getByRole("button", { name: "Mark paid" }));
    await userEvent.click(within(cod).getByRole("button", { name: "Yes, mark paid" }));
    expect(await within(cod).findByRole("alert")).toHaveTextContent("just paid online");
    expect(within(cod).getByTestId("payment-pill")).toHaveTextContent("Pending");
  });
});

describe("orders page payment filter", () => {
  const now = Date.now();
  const iso = (d: number) => new Date(now - d * 86_400_000).toISOString();
  const ids = () => screen.queryAllByTestId("order-id").map((e) => e.textContent);
  function stub() {
    const all = [
      order({ id: "P1", createdAt: iso(1), payment: "eSewa", paymentStatus: "paid" }),
      order({ id: "C2", createdAt: iso(2) }),
      order({ id: "X3", createdAt: iso(3), status: "cancelled" }),
      order({ id: "P20", createdAt: iso(20), manualPayment: { paidAt: iso(19), by: "owner" } }),
      order({ id: "C21", createdAt: iso(21) }),
    ];
    __setStoreForTests({ listOrders: vi.fn(async () => all) } as unknown as DataStore);
  }
  const show = async (sp: object) => render(await OrdersPage({ searchParams: Promise.resolve(sp) }));

  it("pending in Recent: cancelled is in neither list", async () => {
    stub();
    await show({ pay: "pending" });
    expect(ids()).toEqual(["C2"]);
  });
  it("paid", async () => {
    stub();
    await show({ pay: "paid" });
    expect(ids()).toEqual(["P1"]);
  });
  it("works with History and its range; links keep the filter", async () => {
    stub();
    await show({ view: "history", range: "30d", pay: "pending" });
    expect(ids()).toEqual(["C2", "C21"]);
    expect(screen.getByRole("link", { name: "7 days" })).toHaveAttribute("href", "/admin/orders?view=history&range=7d&pay=pending");
    expect(screen.getByRole("link", { name: "Paid" })).toHaveAttribute("href", "/admin/orders?view=history&range=30d&pay=paid");
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("href", "/admin/orders?view=history&range=30d");
  });
  it("an unknown value shows everything", async () => {
    stub();
    await show({ pay: "bogus" });
    expect(ids()).toEqual(["P1", "C2", "X3"]);
    expect(screen.getByRole("link", { name: "All" })).toHaveAttribute("aria-current", "page");
  });
});
