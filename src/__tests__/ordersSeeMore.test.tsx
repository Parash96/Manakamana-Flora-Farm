import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Order } from "@/data/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/admin/actions", () => ({ setOrderStatus: vi.fn() }));
vi.mock("@/app/admin/panelActions", () => ({ openOrder: vi.fn(), setOrderPaid: vi.fn(async () => ({ ok: true })) }));

import { OrdersList } from "@/app/admin/_components/OrdersList";
import { SalesSummary } from "@/app/admin/_components/SalesSummary";
import { statsFor } from "@/app/admin/_lib/salesStats";

const mk = (i: number, over: Partial<Order> = {}): Order => ({
  id: `MFF-${String(i).padStart(4, "0")}`, name: `Cust ${i}`, phone: "9801234567", address: "a", area: "Pokhara", deliveryDate: "2026-12-20",
  payment: "Cash on Delivery", items: [], subtotal: 100 * i, delivery: "by-distance", status: "new", telegramSent: true,
  createdAt: new Date(Date.UTC(2026, 11, 21, 12) - i * 3_600_000).toISOString(), lang: "en", ...over,
});
const many = (n: number) => Array.from({ length: n }, (_, i) => mk(i + 1));
const ids = () => screen.getAllByTestId("order-id").map((e) => e.textContent);

describe("OrdersList See more", () => {
  it("shows 7, then 7 more per click, hides the button when done, focuses the first revealed", async () => {
    render(<OrdersList orders={many(16)} />);
    expect(ids()).toHaveLength(7);
    await userEvent.click(screen.getByRole("button", { name: "See more (9 older)" }));
    expect(ids()).toHaveLength(14);
    expect(within(screen.getAllByRole("article")[7]).getByRole("button", { name: /MFF-0008/ })).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "See more (2 older)" }));
    expect(ids()).toHaveLength(16);
    expect(screen.queryByRole("button", { name: /see more/i })).toBeNull();
  });
  it("no button for 7 or fewer", () => {
    render(<OrdersList orders={many(7)} />);
    expect(screen.queryByRole("button", { name: /see more/i })).toBeNull();
  });
  it("mark paid works on a revealed order and keeps state when more are revealed", async () => {
    render(<OrdersList orders={many(10)} />);
    await userEvent.click(screen.getByRole("button", { name: /see more/i }));
    const row = screen.getByRole("article", { name: "Order MFF-0009" });
    await userEvent.click(within(row).getByRole("button", { name: "Mark paid" }));
    await userEvent.click(within(row).getByRole("button", { name: "Yes, mark paid" }));
    expect(await within(row).findByTestId("payment-pill")).toHaveTextContent(/Paid · by owner/);
    expect(within(row).queryByRole("button", { name: "Mark paid" })).toBeNull();
  });
  it("slices before grouping by day and counts whole days in headings", async () => {
    const orders = Array.from({ length: 9 }, (_, i) => mk(i + 1, { createdAt: new Date(Date.UTC(2026, 11, 21, 6) - i * 60_000).toISOString() }));
    render(<OrdersList orders={orders} groupByDay />);
    expect(ids()).toHaveLength(7);
    expect(screen.getByText(/· 9 orders/)).toBeInTheDocument();
  });
  it("order total includes the delivery fee and shows the quote", async () => {
    const o = mk(1, { deliveryQuote: { fee: 150, vehicle: "car", reason: "Car: 2 big pots", distanceKm: 4.2, lat: 28.2, lng: 84, routed: true } });
    render(<OrdersList orders={[o]} />);
    expect(screen.getByText("Rs. 250")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /MFF-0001/ }));
    expect(screen.getByText(/Car: 2 big pots · 4.2 km/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open pin/i })).toHaveAttribute("href", "https://www.openstreetmap.org/?mlat=28.2&mlon=84#map=17/28.2/84");
  });
});

describe("SalesSummary", () => {
  it("switches period without reload and exposes chart data", async () => {
    const now = new Date("2026-12-21T06:00:00.000Z");
    const orders = [mk(1, { createdAt: "2026-12-21T01:00:00.000Z", manualPayment: { paidAt: "x", by: "owner" } }), mk(2, { createdAt: "2026-12-10T01:00:00.000Z" })];
    const stats = { day: statsFor(orders, "day", now), week: statsFor(orders, "week", now), month: statsFor(orders, "month", now), year: statsFor(orders, "year", now) };
    render(<SalesSummary stats={stats} />);
    expect(screen.getByTestId("stat-count")).toHaveTextContent("1");
    expect(screen.getByTestId("stat-revenue")).toHaveTextContent("Rs. 100");
    await userEvent.click(screen.getByRole("button", { name: "Month" }));
    expect(screen.getByTestId("stat-count")).toHaveTextContent("2");
    expect(screen.getByTestId("stat-unpaid")).toHaveTextContent("Rs. 200");
    expect(screen.getByRole("img", { name: /Dec 2026/ })).toBeInTheDocument();
  });
});
