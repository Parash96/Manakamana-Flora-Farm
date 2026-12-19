import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { launchChecklist } from "@/app/admin/_lib/checklist";
import { defaultSettings } from "@/data/helpers";
import type { Lead, Order } from "@/data/types";

vi.mock("@/app/admin/actions", () => ({
  toggleStock: vi.fn(async () => undefined),
  setOrderStatus: vi.fn(async () => undefined),
  setLeadStatus: vi.fn(async () => undefined),
  retryTelegram: vi.fn(async () => ({ ok: true, sent: 1, failed: 0 })),
  saveSettings: vi.fn(async () => ({ ok: true })),
  sendTestAlert: vi.fn(async () => ({ ok: true })),
  saveProduct: vi.fn(),
  deleteProduct: vi.fn(async () => undefined),
  setOptionPrice: vi.fn(async (_id: string, _key: string, price: number) => ({ ok: true as const, price })),
  sessionActive: vi.fn(async () => true),
  login: vi.fn(),
  logout: vi.fn(),
}));
vi.mock("@/app/admin/panelActions", () => ({
  openOrder: vi.fn(async () => undefined),
  previewBulkPrices: vi.fn(),
  applyBulkPrices: vi.fn(),
}));
const refreshMock = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/products",
}));

import * as actions from "@/app/admin/actions";
import { ProductsList } from "@/app/admin/_components/ProductsList";
import { OrdersList } from "@/app/admin/_components/OrdersList";
import { LeadsList } from "@/app/admin/_components/LeadsList";
import { SettingsForm } from "@/app/admin/_components/SettingsForm";
import { Checklist } from "@/app/admin/_components/Checklist";

const monstera = makeProduct({ id: "monstera", slug: "monstera", name: "Monstera Deliciosa", category: "indoor", priceIsReference: true });
const rose = makeProduct({ id: "rose", slug: "rose", name: "Rose", priceIsReference: false });

beforeEach(() => vi.clearAllMocks());

describe("ProductsList", () => {
  it("renders a switch per plant and per option with exact accessible names", () => {
    render(<ProductsList products={[monstera]} />);
    for (const label of ["Small pot", "Big pot", "Small grow bag", "Big grow bag (7 inch)"]) {
      expect(screen.getByRole("switch", { name: `Monstera Deliciosa — ${label} in stock` })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("switch")).toHaveLength(4); // the plant-level one is the Out of stock button now
    expect(screen.getByRole("link", { name: /edit monstera deliciosa/i })).toHaveAttribute("href", "/admin/products/monstera");
  });
  it("toggles optimistically and calls the action", async () => {
    render(<ProductsList products={[monstera]} />);
    const sw = screen.getByRole("switch", { name: "Monstera Deliciosa — Big pot in stock" });
    await userEvent.click(sw);
    expect(sw).not.toBeChecked();
    expect(actions.toggleStock).toHaveBeenCalledWith("monstera", "pot-big", false);
  });
  it("Out of stock button is a pressed-state toggle on the whole plant (null option key)", async () => {
    render(<ProductsList products={[monstera]} />);
    const btn = screen.getByRole("button", { name: /mark out of stock/i });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(btn);
    expect(actions.toggleStock).toHaveBeenCalledWith("monstera", null, false);
    const pressed = screen.getByRole("button", { name: /^out of stock/i });
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(pressed);
    expect(actions.toggleStock).toHaveBeenLastCalledWith("monstera", null, true);
  });
  it("Out of stock rolls back and reports when the save fails", async () => {
    vi.mocked(actions.toggleStock).mockRejectedValueOnce(new Error("boom"));
    render(<ProductsList products={[monstera]} />);
    await userEvent.click(screen.getByRole("button", { name: /mark out of stock/i }));
    await waitFor(() => expect(screen.getByRole("button", { name: /mark out of stock/i })).toHaveAttribute("aria-pressed", "false"));
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't save/i);
  });
  it("a plant that is out starts pressed", () => {
    render(<ProductsList products={[makeProduct({ id: "x", name: "Fern", inStock: false })]} />);
    expect(screen.getByRole("button", { name: /^out of stock/i })).toHaveAttribute("aria-pressed", "true");
  });
  it("Edit, Out of stock and Delete sit together in one action bar", () => {
    render(<ProductsList products={[monstera]} />);
    const bar = screen.getByRole("link", { name: /edit monstera deliciosa/i }).parentElement!;
    expect(within(bar).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Mark out of stock", "Delete"]);
  });
  it("Delete confirms, deletes, drops the row and refreshes; cancel does nothing", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    render(<ProductsList products={[monstera, rose]} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Monstera Deliciosa" }));
    expect(confirm).toHaveBeenCalledWith("Delete Monstera Deliciosa? This cannot be undone.");
    expect(actions.deleteProduct).not.toHaveBeenCalled();
    confirm.mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole("button", { name: "Delete Monstera Deliciosa" }));
    expect(actions.deleteProduct).toHaveBeenCalledWith("monstera");
    await waitFor(() => expect(screen.queryByText("Monstera Deliciosa")).not.toBeInTheDocument());
    expect(screen.getByText("Rose")).toBeInTheDocument();
    expect(refreshMock).toHaveBeenCalled();
    confirm.mockRestore();
  });
  it("a failed delete keeps the row and says so", async () => {
    vi.spyOn(window, "confirm").mockReturnValueOnce(true);
    vi.mocked(actions.deleteProduct).mockRejectedValueOnce(new Error("boom"));
    render(<ProductsList products={[rose]} />);
    await userEvent.click(screen.getByRole("button", { name: "Delete Rose" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/couldn't delete/i);
    expect(screen.getByText("Rose")).toBeInTheDocument();
  });
  it("rolls back and shows an error when the action fails", async () => {
    vi.mocked(actions.toggleStock).mockRejectedValueOnce(new Error("boom"));
    render(<ProductsList products={[monstera]} />);
    const sw = screen.getByRole("switch", { name: "Monstera Deliciosa — Big pot in stock" });
    await userEvent.click(sw);
    await waitFor(() => expect(sw).toBeChecked());
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn't save/i);
  });
  it("an expired session says so with a login link (message survives)", async () => {
    vi.mocked(actions.toggleStock).mockRejectedValueOnce(new Error("Unauthorized"));
    render(<ProductsList products={[monstera]} />);
    await userEvent.click(screen.getByRole("switch", { name: "Monstera Deliciosa — Big pot in stock" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/your session expired/i);
    expect(within(alert).getByRole("link", { name: /log in again/i })).toHaveAttribute("href", "/admin/login");
  });
  it("an expired session is recognised even when production strips the error message", async () => {
    vi.mocked(actions.toggleStock).mockRejectedValueOnce(new Error("An error occurred in the Server Components render."));
    vi.mocked(actions.sessionActive).mockResolvedValueOnce(false);
    render(<ProductsList products={[monstera]} />);
    await userEvent.click(screen.getByRole("switch", { name: "Monstera Deliciosa — Big pot in stock" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/your session expired/i);
  });
  it("each size price is an editable number input that saves on blur", async () => {
    render(<ProductsList products={[rose]} />);
    const box = screen.getByRole("textbox", { name: "Rose — Big pot price" });
    expect(box).toHaveValue("100");
    expect(box).toHaveAttribute("inputmode", "numeric");
    await userEvent.clear(box);
    await userEvent.type(box, "1,2x50");
    expect(box).toHaveValue("1250");
    await userEvent.tab();
    expect(actions.setOptionPrice).toHaveBeenCalledWith("rose", "pot-big", 1250);
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(box).toHaveValue("1250");
  });
  it("Enter saves once, even when the blur follows", async () => {
    render(<ProductsList products={[rose]} />);
    const box = screen.getByRole("textbox", { name: "Rose — Small pot price" });
    await userEvent.clear(box);
    await userEvent.type(box, "300{Enter}");
    await userEvent.tab();
    expect(actions.setOptionPrice).toHaveBeenCalledTimes(1);
    expect(actions.setOptionPrice).toHaveBeenCalledWith("rose", "pot-small", 300);
  });
  it("an unchanged price calls nothing", async () => {
    render(<ProductsList products={[rose]} />);
    const box = screen.getByRole("textbox", { name: "Rose — Big pot price" });
    await userEvent.click(box);
    await userEvent.tab();
    expect(actions.setOptionPrice).not.toHaveBeenCalled();
  });
  it("an empty or zero price restores the old value with an error, without calling the server", async () => {
    render(<ProductsList products={[rose]} />);
    const box = screen.getByRole("textbox", { name: "Rose — Big pot price" });
    await userEvent.clear(box);
    await userEvent.tab();
    expect(box).toHaveValue("100");
    expect(screen.getByRole("alert")).toHaveTextContent(/above Rs\. 0/);
    await userEvent.clear(box);
    await userEvent.type(box, "0");
    await userEvent.tab();
    expect(box).toHaveValue("100");
    expect(actions.setOptionPrice).not.toHaveBeenCalled();
  });
  it("a refused or failed save restores the old price and shows the error", async () => {
    vi.mocked(actions.setOptionPrice).mockResolvedValueOnce({ ok: false, error: "That size no longer exists. Refresh the page." });
    render(<ProductsList products={[rose]} />);
    const box = screen.getByRole("textbox", { name: "Rose — Big pot price" });
    await userEvent.clear(box);
    await userEvent.type(box, "500");
    await userEvent.tab();
    await waitFor(() => expect(box).toHaveValue("100"));
    expect(screen.getByRole("alert")).toHaveTextContent(/no longer exists/);
    expect(screen.getByText("Not saved")).toBeInTheDocument();
    vi.mocked(actions.setOptionPrice).mockRejectedValueOnce(new Error("boom"));
    await userEvent.clear(box);
    await userEvent.type(box, "600");
    await userEvent.tab();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/couldn't save that price/i));
    expect(box).toHaveValue("100");
  });
  it("follows a refreshed price from the server", () => {
    const { rerender } = render(<ProductsList products={[rose]} />);
    const next = makeProduct({ ...rose, options: rose.options.map((o) => (o.key === "pot-big" ? { ...o, price: 999 } : o)) });
    rerender(<ProductsList products={[next]} />);
    expect(screen.getByRole("textbox", { name: "Rose — Big pot price" })).toHaveValue("999");
  });
  it("shows custom sizes, not just the four standard ones", () => {
    const custom = makeProduct({ id: "c", name: "Cactus", options: [{ key: "mini", label: { en: "Mini", ne: "सानो" }, price: 50, inStock: true }] });
    render(<ProductsList products={[custom]} />);
    expect(screen.getByRole("textbox", { name: "Cactus — Mini price" })).toHaveValue("50");
    expect(screen.getByRole("switch", { name: "Cactus — Mini in stock" })).toBeChecked();
  });
  it("filters by search, category and reference prices only", async () => {
    render(<ProductsList products={[monstera, rose]} />);
    await userEvent.type(screen.getByRole("searchbox", { name: /search/i }), "mons");
    expect(screen.queryByText("Rose")).not.toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox", { name: /search/i }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /category/i }), "indoor");
    expect(screen.queryByText("Rose")).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /category/i }), "");
    await userEvent.click(screen.getByRole("checkbox", { name: /reference prices only/i }));
    expect(screen.getByText("Monstera Deliciosa")).toBeInTheDocument();
    expect(screen.queryByText("Rose")).not.toBeInTheDocument();
  });
});

const order = (over: Partial<Order> = {}): Order => ({
  id: "MFF-20261213-0001", name: "Hari", phone: "+9779801234567", address: "KTM", area: "Kathmandu",
  deliveryDate: "2027-01-01", payment: "Cash on Delivery",
  items: [{ productId: "rose", name: "Rose", optionKey: "pot-big", optionLabel: "Big pot", unitPrice: 100, qty: 2, lineTotal: 200 }],
  subtotal: 200, delivery: "by-distance", status: "new", telegramSent: true, createdAt: "2026-12-13T05:00:00.000Z", lang: "en", ...over,
});

describe("OrdersList", () => {
  it("shows newest first with items, totals, WhatsApp and call links", async () => {
    render(<OrdersList orders={[order({ id: "OLD", createdAt: "2026-12-01T00:00:00.000Z" }), order()]} />);
    const ids = screen.getAllByTestId("order-id").map((e) => e.textContent);
    expect(ids).toEqual(["MFF-20261213-0001", "OLD"]);
    const first = screen.getAllByRole("article")[0];
    await userEvent.click(within(first).getByRole("button", { name: /MFF-20261213-0001/ }));
    expect(within(first).getByText(/Rose \(Big pot\) × 2/)).toBeInTheDocument();
    expect(within(first).getByText(/Total \(plants\): Rs\. 200/)).toBeInTheDocument();
    expect(within(first).getByRole("link", { name: /message on whatsapp/i }).getAttribute("href")).toMatch(/^https:\/\/wa\.me\/9779801234567\?text=/);
    expect(within(first).getByRole("link", { name: /call/i })).toHaveAttribute("href", "tel:+9779801234567");
  });
  it("shows eSewa payment state, ref and a TEST marker; offline orders get the pending pill instead", () => {
    render(
      <OrdersList
        orders={[
          order({ id: "A", payment: "eSewa", paymentStatus: "paid", esewa: { env: "test", uuids: ["u"], attempts: 1, refId: "0LD5CEH" } }),
          order({ id: "B", payment: "eSewa", paymentStatus: "pending", createdAt: "2026-12-12T00:00:00.000Z" }),
          order({ id: "C", payment: "eSewa", paymentStatus: "failed", createdAt: "2026-12-11T00:00:00.000Z" }),
          order({ id: "D", createdAt: "2026-12-10T00:00:00.000Z" }),
        ]}
      />,
    );
    const badges = screen.getAllByTestId("esewa-badge").map((b) => b.textContent);
    expect(badges).toEqual(["Paid · eSewa (TEST) · ref 0LD5CEH", "Awaiting payment · eSewa", "Payment failed · eSewa"]);
  });
  it("shows Khalti payment state, transaction, TEST marker and a refund note; legacy Khalti orders are offline: Pending · Khalti (arranged)", () => {
    render(
      <OrdersList
        orders={[
          order({ id: "A", payment: "Khalti", paymentStatus: "paid", khalti: { env: "test", pidxs: ["p"], attempts: 1, transactionId: "TXN1" } }),
          order({ id: "B", payment: "Khalti", paymentStatus: "pending", createdAt: "2026-12-12T00:00:00.000Z" }),
          order({ id: "C", payment: "Khalti", paymentStatus: "failed", createdAt: "2026-12-11T00:00:00.000Z" }),
          order({ id: "D", payment: "Khalti", createdAt: "2026-12-10T00:00:00.000Z" }),
          order({ id: "E", payment: "Khalti", paymentStatus: "paid", khalti: { env: "live", pidxs: ["p"], attempts: 1, transactionId: "T2", refunded: true }, createdAt: "2026-12-09T00:00:00.000Z" }),
        ]}
      />,
    );
    const badges = screen.getAllByTestId("khalti-badge").map((b) => b.textContent);
    expect(badges).toEqual(["Paid · Khalti (TEST) · txn TXN1", "Awaiting payment · Khalti", "Payment failed · Khalti", "Paid · Khalti · txn T2"]);
    expect(screen.getAllByTestId("khalti-refunded")).toHaveLength(1);
    expect(screen.getByTestId("payment-pill")).toHaveTextContent("Pending · Khalti (arranged)");
  });
  it("changes status via the select", async () => {
    render(<OrdersList orders={[order()]} />);
    await userEvent.click(screen.getByRole("button", { name: /MFF-20261213-0001/ }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /status/i }), "confirmed");
    expect(actions.setOrderStatus).toHaveBeenCalledWith("MFF-20261213-0001", "confirmed");
  });
  it("marks Telegram failures with a retry", async () => {
    render(<OrdersList orders={[order({ telegramSent: false })]} />);
    expect(screen.getByText("Telegram not sent")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(actions.retryTelegram).toHaveBeenCalled();
  });
});

describe("LeadsList", () => {
  const lead: Lead = { id: "L1", name: "Sita", phone: "+9779801234567", topic: "plant", question: "Pet safe?", transcript: [], status: "new", telegramSent: false, createdAt: "2026-12-13T05:00:00.000Z", lang: "en" };
  it("shows the lead, a handled toggle and the Telegram marker", async () => {
    render(<LeadsList leads={[lead]} />);
    expect(screen.getByText("Pet safe?")).toBeInTheDocument();
    expect(screen.getByText("Telegram not sent")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("switch", { name: /handled/i }));
    expect(actions.setLeadStatus).toHaveBeenCalledWith("L1", "handled");
  });
});

describe("SettingsForm", () => {
  it("shows a Test WhatsApp link when a number is saved", () => {
    render(<SettingsForm settings={{ ...defaultSettings(), whatsapp: "9779801069699" }} telegramConfigured />);
    expect(screen.getByRole("link", { name: /test whatsapp/i })).toHaveAttribute("href", "https://wa.me/9779801069699");
  });
  it("hides it when none is saved", () => {
    render(<SettingsForm settings={defaultSettings()} telegramConfigured />);
    expect(screen.queryByRole("link", { name: /test whatsapp/i })).not.toBeInTheDocument();
  });
  it("shows the server's validation error on save", async () => {
    vi.mocked(actions.saveSettings).mockResolvedValueOnce({ ok: false, error: "Enter a Nepali mobile number (98XXXXXXXX)" });
    render(<SettingsForm settings={defaultSettings()} telegramConfigured />);
    await userEvent.type(screen.getByLabelText(/whatsapp number/i), "12345");
    await userEvent.click(screen.getByRole("button", { name: /save settings/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a Nepali mobile number");
  });
  it("send test alert reports success", async () => {
    render(<SettingsForm settings={defaultSettings()} telegramConfigured />);
    await userEvent.click(screen.getByRole("button", { name: /send test alert/i }));
    expect(await screen.findByText(/test alert sent/i)).toBeInTheDocument();
  });
});

describe("launch checklist", () => {
  it("lists blank settings, missing Telegram and reference prices", () => {
    const items = launchChecklist({ settings: defaultSettings(), telegramConfigured: false, referenceCount: 7 });
    const labels = items.map((i) => i.label);
    expect(labels).toEqual(expect.arrayContaining(["WhatsApp number", "Phone number", "Email", "Hours"]));
    expect(labels.some((l) => /Telegram/.test(l))).toBe(true);
    expect(labels.some((l) => /7 reference prices/.test(l))).toBe(true);
  });
  it("is empty when everything is filled", () => {
    const s = { ...defaultSettings(), whatsapp: "977980", phone: "01", email: "a@b.c", address: "x", mapQuery: "x", hours: { en: "9-5", ne: "9-5" } };
    expect(launchChecklist({ settings: s, telegramConfigured: true, referenceCount: 0 })).toEqual([]);
  });
  it("renders items as links and a done message when empty", () => {
    const { rerender } = render(<Checklist items={[{ key: "wa", label: "WhatsApp number", href: "/admin/settings" }]} />);
    expect(screen.getByRole("link", { name: "WhatsApp number" })).toHaveAttribute("href", "/admin/settings");
    rerender(<Checklist items={[]} />);
    expect(screen.getByText(/ready to launch/i)).toBeInTheDocument();
  });
});
