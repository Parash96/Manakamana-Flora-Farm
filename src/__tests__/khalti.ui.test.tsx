import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import { nepalTomorrow } from "@/data/schemas";

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/checkout",
  useRouter: () => ({ push, replace, refresh: vi.fn(), prefetch: vi.fn() }),
}));
const win = { go: vi.fn(), close: vi.fn() };
const reserve = vi.fn(() => win);
vi.mock("@/lib/openUrl", () => ({ isMobileDevice: () => false, reserveWindow: () => reserve(), openUrl: vi.fn() }));
const goToKhalti = vi.fn((u: unknown) => typeof u === "string" && u.startsWith("https://test-pay.khalti.com/"));
vi.mock("@/lib/khaltiClient", async (orig) => ({ ...(await orig<typeof import("@/lib/khaltiClient")>()), goToKhalti: (u: unknown) => goToKhalti(u) }));

import { ShopProviders } from "@/components/ShopProviders";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { cartStore } from "@/cart/cartStore";

const catalog = toCatalog([makeProduct(), makeProduct({ id: "p2", slug: "tulip", name: "Tulip" })]);
const URL_OK = "https://test-pay.khalti.com/?pidx=PIDX1";
const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  [push, replace, reserve, goToKhalti, win.go, win.close].forEach((m) => m.mockClear());
  vi.unstubAllGlobals();
});

async function place(response: ReturnType<typeof respond>, lang: "en" | "ne" = "en") {
  cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 }]);
  const user = userEvent.setup();
  vi.stubGlobal("fetch", response);
  render(
    <ShopProviders lang={lang} catalog={catalog}>
      <CheckoutForm lang={lang} whatsapp="9779812345678" phone="01-5551234" />
    </ShopProviders>,
  );
  await user.type(await screen.findByLabelText(lang === "en" ? /full name/i : /नाम/), "Sita Sharma");
  await user.type(screen.getByLabelText(lang === "en" ? /phone/i : /फोन/), "9812345678");
  await user.type(screen.getByLabelText(lang === "en" ? /delivery address/i : /ठेगाना/), "Chauthe 5");
  fireEvent.change(screen.getByLabelText(lang === "en" ? /preferred delivery date/i : /मिति/), { target: { value: nepalTomorrow(new Date()) } });
  await user.selectOptions(document.getElementById("co-payment") as HTMLSelectElement, "Khalti");
  await user.click(screen.getByRole("button", { name: lang === "en" ? /place order/i : /अर्डर/ }));
}

describe("checkout with Khalti", () => {
  it("offers Khalti, then follows the payment url instead of opening WhatsApp, and clears the cart", async () => {
    await place(respond(201, { id: "MFF-20261219-0001", message: "m", waUrl: null, khalti: { paymentUrl: URL_OK } }));
    await waitFor(() => expect(goToKhalti).toHaveBeenCalledWith(URL_OK));
    expect(win.close).toHaveBeenCalled(); // the reserved WhatsApp tab is not left blank
    expect(push).not.toHaveBeenCalled();
    expect(cartStore.load()).toEqual([]);
    expect(screen.getByRole("button", { name: /redirecting to khalti/i })).toBeDisabled();
  });

  it("refuses to follow a URL that is not Khalti's", async () => {
    await place(respond(201, { id: "MFF-20261219-0002", message: "m", waUrl: null, khalti: { paymentUrl: "https://evil.example/pay" } }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261219-0002?payment=unavailable"));
    expect(goToKhalti).not.toHaveBeenCalled();
  });

  it("order saved but Khalti could not start: order page with the unavailable notice", async () => {
    await place(respond(201, { id: "MFF-20261219-0003", message: "m", waUrl: null, khaltiUnavailable: true }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261219-0003?payment=unavailable"));
  });

  it("when Khalti is not configured the old WhatsApp-arranged flow runs unchanged", async () => {
    await place(respond(201, { id: "MFF-20261219-0004", message: "m", waUrl: "https://wa.me/9779812345678?text=x" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261219-0004"));
    expect(win.go).toHaveBeenCalledWith("https://wa.me/9779812345678?text=x");
    expect(goToKhalti).not.toHaveBeenCalled();
  });

  it("shows the minimum-amount message on the payment field", async () => {
    await place(respond(422, { errors: { payment: "khalti-min" } }));
    expect(await screen.findByText(/at least Rs 10/i)).toBeInTheDocument();
  });

  it("speaks Nepali while redirecting", async () => {
    await place(respond(201, { id: "MFF-20261219-0005", message: "m", waUrl: null, khalti: { paymentUrl: URL_OK } }), "ne");
    expect(await screen.findByRole("button", { name: /Khalti मा लैजाँदै/ })).toBeDisabled();
  });
});

describe("order page Khalti banner", () => {
  const ID = "MFF-20261219-0001";
  const khalti = (extra: object = {}) => ({ method: "Khalti" as const, ...extra });

  it("shows Paid with Khalti and the transaction only when the stored order is paid", () => {
    render(<OrderThanks lang="en" id={ID} payment="success" pay={khalti({ status: "paid", refId: "TXN9", env: "test" })} />);
    expect(screen.getByText(/Paid with Khalti/)).toHaveTextContent("(TEST)");
    expect(screen.getByText(/TXN9/)).toBeInTheDocument();
    expect(screen.queryByText(/esewa/i)).toBeNull();
  });
  it("does not trust ?payment=success when the stored order is not paid", () => {
    render(<OrderThanks lang="en" id={ID} payment="success" pay={khalti({ status: "pending" })} />);
    expect(screen.queryByText(/Paid with Khalti/)).toBeNull();
    expect(screen.getByText(/confirming your payment/i)).toBeInTheDocument();
  });
  it("failed: retry posts to the Khalti start endpoint and follows the new url", async () => {
    vi.stubGlobal("fetch", respond(200, { paymentUrl: URL_OK }));
    render(<OrderThanks lang="en" id={ID} payment="failed" pay={khalti({ status: "pending" })} phone="01-5551234" />);
    expect(screen.getByText("Khalti payment didn't go through")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pay with Khalti again" }));
    await waitFor(() => expect(goToKhalti).toHaveBeenCalledWith(URL_OK));
    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/payments/khalti/start");
    expect(JSON.parse(init.body as string)).toEqual({ orderId: ID });
  });
  it("retry: pending, limit and error messages", async () => {
    vi.stubGlobal("fetch", respond(200, { pending: true }));
    const a = render(<OrderThanks lang="en" id={ID} payment="failed" pay={khalti({ status: "pending" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with Khalti again" }));
    expect(await screen.findByText(/still confirming your earlier payment/i)).toBeInTheDocument();
    a.unmount();
    vi.stubGlobal("fetch", respond(409, { error: "too-many-attempts" }));
    const b = render(<OrderThanks lang="en" id={ID} payment="failed" pay={khalti({ status: "pending" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with Khalti again" }));
    expect(await screen.findByText(/too many payment attempts/i)).toBeInTheDocument();
    b.unmount();
    vi.stubGlobal("fetch", respond(503, { error: "unavailable" }));
    render(<OrderThanks lang="en" id={ID} payment="failed" pay={khalti({ status: "failed" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with Khalti again" }));
    expect(await screen.findByText(/couldn't start the payment/i)).toBeInTheDocument();
    expect(goToKhalti).not.toHaveBeenCalled();
  });
  it("unavailable notice names Khalti", () => {
    render(<OrderThanks lang="en" id={ID} payment="unavailable" pay={khalti({ status: "pending" })} />);
    expect(screen.getByText("Khalti is not available right now")).toBeInTheDocument();
  });
});
