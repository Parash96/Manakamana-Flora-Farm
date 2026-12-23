import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { PaymentReportBox } from "@/components/checkout/PaymentReportBox";
import { PaymentStatus } from "@/app/admin/_components/PaymentStatus";
import { toOrderView } from "@/lib/orderView";
import type { Order } from "@/data/types";

const ID = "MFF-20261223-0001";
const pay = { title: "eSewa", rows: [], amountLabel: "" } as never;
const order = (over: Partial<Order> = {}) =>
  ({
    id: ID, name: "Sita", phone: "+9779812345678", address: "x", area: "Pokhara", deliveryDate: "2026-12-25", payment: "eSewa",
    items: [{ productId: "p1", name: "Rose", optionKey: "k", optionLabel: "Pot", unitPrice: 100, qty: 1, lineTotal: 100 }],
    subtotal: 100, delivery: "by-distance", status: "new", telegramSent: false, lang: "en", createdAt: "2026-12-23T00:00:00Z", ...over,
  }) as Order;

afterEach(() => vi.unstubAllGlobals());

describe("PaymentReportBox", () => {
  it("submits the code and shows the done text", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, code: "0ABC123" }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    render(<PaymentReportBox lang="en" orderId={ID} />);
    await userEvent.type(screen.getByLabelText(/transaction code/i), " 0abc 123 ");
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(await screen.findByText(/Code: 0ABC123/)).toBeInTheDocument();
    expect(f.mock.calls[0][0]).toBe(`/api/orders/${ID}/payment-report`);
  });
  it("shows the invalid and limit errors", async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response("{}", { status: 400 })).mockResolvedValueOnce(new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", f);
    render(<PaymentReportBox lang="en" orderId={ID} />);
    await userEvent.type(screen.getByLabelText(/transaction code/i), "abc");
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/doesn't look right/);
    await userEvent.click(screen.getByRole("button", { name: "I've paid" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Too many tries/));
  });
  it("starts in the done state when a code was already sent, and speaks Nepali", () => {
    render(<PaymentReportBox lang="ne" orderId={ID} reported="ABC12345" />);
    expect(screen.getByText(/कोड: ABC12345/)).toBeInTheDocument();
  });
});

describe("OrderThanks report box", () => {
  const view = toOrderView(order());
  it("hidden unless the page passes report; hidden for COD", () => {
    const { rerender } = render(<OrderThanks lang="en" id={ID} manual={pay} order={view} />);
    expect(screen.queryByTestId("payment-report-box")).toBeNull();
    rerender(<OrderThanks lang="en" id={ID} manual={pay} order={view} report={{}} />);
    expect(screen.getByTestId("payment-report-box")).toBeInTheDocument();
    rerender(<OrderThanks lang="en" id={ID} order={toOrderView(order({ payment: "Cash on Delivery" }))} report={{}} />);
    expect(screen.queryByTestId("payment-report-box")).toBeNull();
  });
});

describe("admin badge", () => {
  it("shows the reported code, and not once paid", () => {
    const o = order({ paymentReport: { code: "ABC12345", reportedAt: "x", count: 1 } });
    const { rerender } = render(<PaymentStatus order={o} />);
    expect(screen.getByTestId("payment-report-badge")).toHaveTextContent("Payment reported · code ABC12345");
    rerender(<PaymentStatus order={{ ...o, manualPayment: { paidAt: "x", by: "owner" } }} />);
    expect(screen.queryByTestId("payment-report-badge")).toBeNull();
  });
});
