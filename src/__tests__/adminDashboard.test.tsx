import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ ok: true }));
vi.mock("@/lib/adminSession", () => ({ hasAdminSession: async () => session.ok }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { __setStoreForTests, type DataStore } from "@/data/store";
import type { Order } from "@/data/types";
import Dashboard from "@/app/admin/(panel)/page";

const products = [
  makeProduct({ id: "rose", slug: "rose", name: "Rose", images: [{ url: "/img/products/rose-960.webp", alt: "Rose" }] }),
  makeProduct({ id: "jasmine", slug: "jasmine", name: "Jasmine", createdAt: "2026-02-01T00:00:00.000Z" }),
  makeProduct({ id: "fern", slug: "fern", name: "Fern", createdAt: "2026-03-01T00:00:00.000Z" }),
];

function stub(orders: Order[]) {
  __setStoreForTests({
    listProducts: async () => products,
    listOrders: async () => orders,
    listLeads: async () => [],
    getSettings: async () => defaultSettings(),
  } as unknown as DataStore);
}

async function show(period?: string) {
  const ui = await Dashboard({ searchParams: Promise.resolve(period ? { period } : {}) });
  return render(ui);
}

afterEach(() => {
  __setStoreForTests(undefined);
  session.ok = true;
});

describe("admin dashboard sales cards", () => {
  it("shows the empty state for best sellers and lists products at 0 sold as lowest sellers", async () => {
    stub([]);
    await show();
    const best = screen.getByRole("region", { name: "Best sellers" });
    expect(within(best).getByText("No sales yet — this fills in once orders come in.")).toBeInTheDocument();
    const lowest = screen.getByRole("region", { name: "Lowest sellers" });
    const rows = within(lowest).getAllByRole("link");
    expect(rows.map((r) => r.getAttribute("href"))).toEqual(["/admin/products/rose", "/admin/products/jasmine", "/admin/products/fern"]);
    expect(within(lowest).getAllByText("0 sold")).toHaveLength(3);
  });

  it("ranks a sale with units and revenue, links to the edit page, and switches period", async () => {
    const order: Order = {
      id: "MFF-20261213-001", name: "T", phone: "9800000000", address: "A", area: "Kathmandu", deliveryDate: "2026-12-20",
      payment: "Cash on Delivery", subtotal: 2800, delivery: "by-distance", status: "new", telegramSent: true,
      createdAt: "2020-01-01T00:00:00.000Z", lang: "en",
      items: [{ productId: "rose", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 1400, qty: 2, lineTotal: 2800 }],
    };
    stub([order]);
    const { unmount } = await show(); // last 30 days: the 2020 order is out
    expect(within(screen.getByRole("region", { name: "Best sellers" })).getByText(/No sales yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Last 30 days" })).toHaveAttribute("aria-current", "page");
    unmount();

    await show("all");
    expect(screen.getByRole("link", { name: "All time" })).toHaveAttribute("aria-current", "page");
    const best = screen.getByRole("region", { name: "Best sellers" });
    const row = within(best).getByRole("link", { name: /Rose/ });
    expect(row).toHaveAttribute("href", "/admin/products/rose");
    expect(within(row).getByText("2 sold")).toBeInTheDocument();
    expect(within(row).getByText("Rs. 2,800")).toBeInTheDocument();
    const lowest = screen.getByRole("region", { name: "Lowest sellers" });
    expect(within(lowest).queryByText("Rose")).toBeNull();
  });

  it("redirects to the login page without an admin session", async () => {
    stub([]);
    session.ok = false;
    await expect(Dashboard({ searchParams: Promise.resolve({}) })).rejects.toThrow("redirect:/admin/login");
  });

  it("notes when the ranking is based on the newest 1,000 orders", async () => {
    const base: Order = {
      id: "x", name: "T", phone: "9800000000", address: "A", area: "Kathmandu", deliveryDate: "2026-12-20",
      payment: "Cash on Delivery", subtotal: 0, delivery: "by-distance", status: "new", telegramSent: true,
      createdAt: "2020-01-01T00:00:00.000Z", lang: "en", items: [],
    };
    stub(Array.from({ length: 1000 }, (_, i) => ({ ...base, id: `o${i}` })));
    const { unmount } = await show();
    expect(screen.getByText("Based on the newest 1,000 orders")).toBeInTheDocument();
    unmount();
    stub([base]);
    await show();
    expect(screen.queryByText(/newest 1,000 orders/)).toBeNull();
  });
});
