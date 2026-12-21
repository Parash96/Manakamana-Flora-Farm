import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import { nepalTomorrow } from "@/data/schemas";
import { waUrl } from "@/lib/whatsapp";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/checkout",
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

const go = vi.fn();
const close = vi.fn();
const navigateTab = vi.fn();
let mobile = false;
vi.mock("@/lib/openUrl", () => ({
  isMobileDevice: () => mobile,
  reserveWindow: () => ({ go, close }),
  openUrl: (u: string) => navigateTab(u),
}));

vi.mock("@/components/checkout/DeliveryMap", async () => ({ default: (await import("./deliveryPin")).FakeMap }));
import { dropPin } from "./deliveryPin";
import { ShopProviders } from "@/components/ShopProviders";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { CartView } from "@/components/checkout/CartView";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { cartStore } from "@/cart/cartStore";

const rose = makeProduct();
const tulip = makeProduct({ id: "p2", slug: "tulip", name: "Tulip", localName: "ट्युलिप" });
const catalog = toCatalog([rose, tulip]);
const WA = "9779812345678";

function seedCart() {
  cartStore.save([
    { productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 },
    { productId: "p2", slug: "tulip", optionKey: "pot-small", qty: 1, unitPrice: 100 },
  ]);
}

function Checkout({ lang = "en" as const, whatsapp = WA, phone = "01-5551234" }) {
  return (
    <ShopProviders lang={lang} catalog={catalog}>
      <CheckoutForm lang={lang} whatsapp={whatsapp} phone={phone} />
    </ShopProviders>
  );
}

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/full name/i), "Sita Sharma");
  await user.type(screen.getByLabelText(/phone/i), "9812345678");
  await user.type(screen.getByLabelText(/delivery address/i), "Chauthe 5");
  fireEvent.change(screen.getByLabelText(/preferred delivery date/i), { target: { value: nepalTomorrow(new Date()) } });
  await dropPin(user);
}

const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  go.mockClear();
  close.mockClear();
  navigateTab.mockClear();
  mobile = false;
  vi.unstubAllGlobals();
});

describe("checkout form", () => {
  it("shows inline errors for name, phone, address and date and focuses the name field", async () => {
    seedCart();
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    render(<Checkout />);
    await user.click(await screen.findByRole("button", { name: /place order/i }));
    const name = screen.getByLabelText(/full name/i);
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(name).toHaveFocus();
    for (const label of [/full name/i, /phone/i, /delivery address/i, /preferred delivery date/i]) {
      const field = screen.getByLabelText(label);
      const errId = field.getAttribute("aria-describedby")!.split(" ").find((i) => i.endsWith("-error"))!;
      expect(document.getElementById(errId)).toHaveTextContent(/\w/);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("has no area choice (delivery is Pokhara only) and offers the three payment methods (no Khalti)", async () => {
    seedCart();
    render(<Checkout />);
    await screen.findByLabelText(/payment method/i);
    expect(screen.queryByLabelText(/^area/i)).toBeNull();
    const pay = screen.getByLabelText(/payment method/i);
    expect(within(pay).getAllByRole("option").map((o) => (o as HTMLOptionElement).value)).toEqual(["Cash on Delivery", "eSewa", "Bank Transfer"]);
  });

  it("sets the date minimum to tomorrow in Nepal time", async () => {
    seedCart();
    render(<Checkout />);
    const date = await screen.findByLabelText(/preferred delivery date/i);
    await waitFor(() => expect(date).toHaveAttribute("min", nepalTomorrow(new Date())));
  });

  it("hides the honeypot off-screen from assistive tech and keyboard", async () => {
    seedCart();
    const { container } = render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    const hp = container.querySelector('input[name="website"]') as HTMLInputElement;
    expect(hp).toHaveAttribute("tabindex", "-1");
    expect(hp).toHaveAttribute("autocomplete", "off");
    expect(hp.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("on 201 reserves the window, opens waUrl there, saves the hand-off, clears the cart and goes to /order/<id>", async () => {
    seedCart();
    const user = userEvent.setup();
    const url = waUrl(WA, "hello");
    const fetchMock = respond(201, { id: "MFF-20261213-0001", message: "hello", waUrl: url });
    vi.stubGlobal("fetch", fetchMock);
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261213-0001"));
    expect(go).toHaveBeenCalledWith(url);
    expect(close).not.toHaveBeenCalled();
    expect(cartStore.load()).toEqual([]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.customer).toMatchObject({ name: "Sita Sharma", phone: "+9779812345678", area: "Pokhara", payment: "Cash on Delivery" });
    expect(body.lines).toHaveLength(2);
    expect(body.hp).toBe("");
    expect(typeof body.elapsedMs).toBe("number");
    expect(body.startedAt).toBeUndefined();
    expect(JSON.parse(sessionStorage.getItem("mff-order:MFF-20261213-0001")!)).toEqual({ waUrl: url, auto: false });
  });

  it("on 201 with no waUrl still goes to the thank-you page and closes the reserved window", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(201, { id: "MFF-20261213-0002", message: "m", waUrl: null }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261213-0002"));
    expect(go).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(cartStore.load()).toEqual([]);
  });

  it("on mobile does not open a popup; the thank-you page gets an auto-open hand-off", async () => {
    mobile = true;
    seedCart();
    const user = userEvent.setup();
    const url = waUrl(WA, "hello");
    vi.stubGlobal("fetch", respond(201, { id: "MFF-20261213-0003", message: "hello", waUrl: url }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261213-0003"));
    expect(go).not.toHaveBeenCalled();
    expect(navigateTab).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem("mff-order:MFF-20261213-0003")!)).toEqual({ waUrl: url, auto: true });
  });

  it("does not send twice on a double click", async () => {
    seedCart();
    const user = userEvent.setup();
    let resolve!: (r: Response) => void;
    const fetchMock = vi.fn().mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    vi.stubGlobal("fetch", fetchMock);
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    const btn = screen.getByRole("button", { name: /place order/i });
    await user.dblClick(btn);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /placing order/i })).toBeDisabled();
    resolve(new Response(JSON.stringify({ id: "MFF-20261213-0004", message: "m", waUrl: null }), { status: 201 }));
    await waitFor(() => expect(push).toHaveBeenCalled());
  });

  it("shows a 409 notice next to the line and updates the cart without clearing it", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      respond(409, {
        notices: [
          { productId: "p1", optionKey: "bag-small", kind: "price" },
          { productId: "p2", optionKey: "pot-small", kind: "out-of-stock" },
        ],
        lines: [{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 150 }],
      }),
    );
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByText(/price of Rose has changed/i)).toBeInTheDocument();
    expect(screen.getByText(/Tulip \(Small pot\) is out of stock/i)).toBeInTheDocument();
    expect(cartStore.load()).toEqual([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 150 }]);
    expect(screen.getByLabelText(/full name/i)).toHaveValue("Sita Sharma");
    expect(push).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    expect(screen.getAllByText("Rs. 300").length).toBeGreaterThan(0);
  });

  it("maps server 422 errors onto fields", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(422, { errors: { phone: "Enter a valid phone number" } }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    const phone = await screen.findByLabelText(/phone/i);
    await waitFor(() => expect(phone).toHaveAttribute("aria-invalid", "true"));
    expect(phone).toHaveFocus();
  });

  it("network failure: says the order is not confirmed, keeps the cart, offers a temporary WhatsApp message", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/NOT confirmed/i);
    expect(alert).not.toHaveTextContent(/thank you/i);
    expect(cartStore.load()).toHaveLength(2);
    expect(push).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
    const link = screen.getByRole("link", { name: /send order on whatsapp/i });
    const href = link.getAttribute("href")!;
    expect(href).toMatch(new RegExp(`^https://wa\\.me/${WA}\\?text=`));
    const text = decodeURIComponent(href.split("?text=")[1]);
    expect(text).toMatch(/Order ID: MFF-\d{8}-T[A-Z0-9]{4}/);
    expect(text).toContain("⚠️ Not recorded online");
    expect(text).toContain("Sita Sharma");
    expect(screen.getByRole("button", { name: /place order/i })).toBeEnabled();
  });

  it("202 (honeypot) is treated as a failure, never as success", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(202, { id: null }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/NOT confirmed/i);
    expect(push).not.toHaveBeenCalled();
    expect(cartStore.load()).toHaveLength(2);
  });

  it("without a WhatsApp number a failure shows the phone number instead of a link", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(500, {}));
    render(<Checkout whatsapp="" phone="01-5551234" />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("01-5551234");
    expect(screen.queryByRole("link", { name: /send order on whatsapp/i })).toBeNull();
  });

  it("a 422 with no field error (e.g. lines) still gets the not-confirmed WhatsApp fallback", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(422, { errors: { lines: "Your cart is empty" } }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/NOT confirmed/i);
    expect(screen.getByRole("link", { name: /send order on whatsapp/i }).getAttribute("href")).toContain(encodeURIComponent("Not recorded online"));
    expect(cartStore.load()).toHaveLength(2);
    expect(push).not.toHaveBeenCalled();
  });

  it("429 shows the too-many-orders message", async () => {
    seedCart();
    const user = userEvent.setup();
    vi.stubGlobal("fetch", respond(429, { error: "too-many" }));
    render(<Checkout />);
    await screen.findByLabelText(/full name/i);
    await fillValid(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/too many orders from this connection/i);
    expect(alert).toHaveTextContent(/NOT confirmed/i);
    expect(screen.getByRole("link", { name: /send order on whatsapp/i }).getAttribute("href")).toContain(encodeURIComponent("Not recorded online"));
    expect(cartStore.load()).toHaveLength(2);
  });

  it("totals use Rs. and the delivery-by-distance line, never a delivery number", async () => {
    seedCart();
    render(<Checkout />);
    expect(await screen.findAllByText("Rs. 300")).not.toHaveLength(0);
    expect(screen.getByText("Total (plants)")).toBeInTheDocument();
    expect(screen.getByText(/Delivery charges apply according to distance/)).toBeInTheDocument();
  });

  it("an empty cart links back to the shop instead of showing the form", async () => {
    render(<Checkout />);
    expect(await screen.findByRole("link", { name: /shop plants/i })).toHaveAttribute("href", "/shop");
    expect(screen.queryByLabelText(/full name/i)).toBeNull();
  });
});

describe("cart page", () => {
  it("lists lines with qty, option change and remove, totals in Rs., and a checkout link", async () => {
    seedCart();
    const user = userEvent.setup();
    render(
      <ShopProviders lang="en" catalog={catalog}>
        <CartView lang="en" />
      </ShopProviders>,
    );
    expect(await screen.findByText("Rose")).toBeInTheDocument();
    expect(screen.getByText("Total (plants)")).toBeInTheDocument();
    expect(screen.getAllByText("Rs. 300").length).toBeGreaterThan(0);
    expect(screen.getByText(/Delivery charges apply according to distance/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /checkout/i })).toHaveAttribute("href", "/checkout");
    const sizes = screen.getAllByRole("combobox", { name: /size/i });
    await user.selectOptions(sizes[0], "pot-big");
    expect(cartStore.load().find((l) => l.productId === "p1")?.optionKey).toBe("pot-big");
    await user.click(screen.getByRole("button", { name: /remove tulip/i }));
    expect(cartStore.load().map((l) => l.productId)).toEqual(["p1"]);
  });

  it("a saved line whose size was removed is dropped with a notice, without crashing", async () => {
    cartStore.save([
      { productId: "p1", slug: "rose", optionKey: "pot-small", qty: 1, unitPrice: 100 },
      { productId: "p1", slug: "rose", optionKey: "ghost-size", qty: 1, unitPrice: 100 },
    ]);
    render(
      <ShopProviders lang="en" catalog={catalog}>
        <CartView lang="en" />
      </ShopProviders>,
    );
    expect(await screen.findByText("Rose")).toBeInTheDocument();
    expect(screen.getByText("Your cart changed")).toBeInTheDocument();
    expect(cartStore.load().map((l) => l.optionKey)).toEqual(["pot-small"]);
  });

  it("empty state links to the shop", async () => {
    render(
      <ShopProviders lang="ne" catalog={catalog}>
        <CartView lang="ne" />
      </ShopProviders>,
    );
    expect(await screen.findByRole("link", { name: "बिरुवा किन्नुहोस्" })).toHaveAttribute("href", "/ne/shop");
  });
});

describe("thank-you page", () => {
  it("shows the exact brief text and the order id for a server id", () => {
    render(<OrderThanks lang="en" id="MFF-20261213-0007" />);
    expect(screen.getByText("Thank you! We've received your order and will contact you shortly to confirm.")).toBeInTheDocument();
    expect(
      screen.getByText("Thank you for choosing Plant House Manakamana Nursery. We will deliver your order shortly. Delivery charges apply based on the distance."),
    ).toBeInTheDocument();
    expect(screen.getByText("MFF-20261213-0007")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /send on whatsapp/i })).toBeNull();
  });

  it("shows a Send on WhatsApp button from the hand-off, and opens it once on mobile", async () => {
    mobile = true;
    const url = waUrl(WA, "hello");
    sessionStorage.setItem("mff-order:MFF-20261213-0008", JSON.stringify({ waUrl: url, auto: true }));
    const { unmount } = render(<OrderThanks lang="en" id="MFF-20261213-0008" />);
    expect(await screen.findByRole("link", { name: /send on whatsapp/i })).toHaveAttribute("href", url);
    await waitFor(() => expect(navigateTab).toHaveBeenCalledWith(url));
    unmount();
    render(<OrderThanks lang="en" id="MFF-20261213-0008" />);
    await screen.findByRole("link", { name: /send on whatsapp/i });
    expect(navigateTab).toHaveBeenCalledTimes(1);
  });

  it("never claims receipt for a temporary T-id", () => {
    render(<OrderThanks lang="en" id="MFF-20261213-TAB12" />);
    expect(screen.queryByText(/received your order/i)).toBeNull();
    expect(screen.getByRole("heading", { name: /can't confirm/i })).toBeInTheDocument();
  });
});
