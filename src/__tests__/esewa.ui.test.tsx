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
const reserve = vi.fn(() => ({ go: vi.fn(), close: vi.fn() }));
vi.mock("@/lib/openUrl", () => ({ isMobileDevice: () => false, reserveWindow: () => reserve(), openUrl: vi.fn() }));

vi.mock("@/components/checkout/DeliveryMap", async () => ({ default: (await import("./deliveryPin")).FakeMap }));
import { dropPin } from "./deliveryPin";
import { ShopProviders } from "@/components/ShopProviders";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { cartStore } from "@/cart/cartStore";

const catalog = toCatalog([makeProduct(), makeProduct({ id: "p2", slug: "tulip", name: "Tulip" })]);
const ACTION = "https://rc-epay.esewa.com.np/api/epay/main/v2/form";
const FIELDS = { amount: "200", total_amount: "200", transaction_uuid: "MFF-20261218-0001-1-abc123", signature: "sig" };

const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

let submit: ReturnType<typeof vi.spyOn>;
let submitted: Array<{ action: string; method: string; data: Record<string, string> }>;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  replace.mockClear();
  reserve.mockClear();
  vi.unstubAllGlobals();
  submitted = [];
  submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function (this: HTMLFormElement) {
    submitted.push({ action: this.action, method: this.method, data: Object.fromEntries(new FormData(this) as unknown as Iterable<[string, string]>) });
  });
});
afterEach(() => submit.mockRestore());

async function placeEsewaOrder(response: ReturnType<typeof respond>) {
  cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 }]);
  const user = userEvent.setup();
  vi.stubGlobal("fetch", response);
  render(
    <ShopProviders lang="en" catalog={catalog}>
      <CheckoutForm lang="en" whatsapp="9779812345678" phone="01-5551234" />
    </ShopProviders>,
  );
  await user.type(await screen.findByLabelText(/full name/i), "Sita Sharma");
  await user.type(screen.getByLabelText(/phone/i), "9812345678");
  await user.type(screen.getByLabelText(/delivery address/i), "Chauthe 5");
  fireEvent.change(screen.getByLabelText(/preferred delivery date/i), { target: { value: nepalTomorrow(new Date()) } });
  await user.selectOptions(screen.getByLabelText(/payment method/i), "eSewa");
  await dropPin(user);
  await user.click(screen.getByRole("button", { name: /place order/i }));
}

describe("checkout with eSewa", () => {
  it("posts the signed fields to eSewa instead of opening WhatsApp, and clears the cart", async () => {
    await placeEsewaOrder(respond(201, { id: "MFF-20261218-0001", message: "m", waUrl: null, esewa: { action: ACTION, fields: FIELDS } }));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(submitted[0]).toMatchObject({ action: ACTION, method: "post", data: FIELDS });
    expect(reserve).not.toHaveBeenCalled(); // no stray blank WhatsApp tab
    expect(push).not.toHaveBeenCalled();
    expect(cartStore.load()).toEqual([]);
    expect(screen.getByRole("button", { name: /redirecting to esewa/i })).toBeDisabled();
  });

  it("refuses to post to any URL that is not eSewa's", async () => {
    await placeEsewaOrder(respond(201, { id: "MFF-20261218-0002", message: "m", waUrl: null, esewa: { action: "https://evil.example/form", fields: FIELDS } }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261218-0002?payment=unavailable"));
    expect(submitted).toHaveLength(0);
  });

  it("goes to the order page with an unavailable notice when the server could not start eSewa", async () => {
    await placeEsewaOrder(respond(201, { id: "MFF-20261218-0003", message: "m", waUrl: null, esewaUnavailable: true }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/order/MFF-20261218-0003?payment=unavailable"));
    expect(submitted).toHaveLength(0);
  });
});

describe("order page payment banner", () => {
  const ID = "MFF-20261218-0001";
  it("shows Paid with eSewa and the ref only when the stored order is paid", () => {
    render(<OrderThanks lang="en" id={ID} payment="success" pay={{ status: "paid", refId: "0LD5CEH", env: "live" }} />);
    expect(screen.getByText("Paid with eSewa")).toBeInTheDocument();
    expect(screen.getByText(/0LD5CEH/)).toBeInTheDocument();
  });
  it("does not trust ?payment=success when the stored order is not paid", () => {
    render(<OrderThanks lang="en" id={ID} payment="success" pay={{ status: "pending" }} />);
    expect(screen.queryByText("Paid with eSewa")).toBeNull();
    expect(screen.getByText(/confirming your payment/i)).toBeInTheDocument();
  });
  it("failed: explains, keeps the order, and retries by posting a fresh form", async () => {
    vi.stubGlobal("fetch", respond(200, { action: ACTION, fields: FIELDS }));
    render(<OrderThanks lang="en" id={ID} payment="failed" pay={{ status: "pending" }} phone="01-5551234" />);
    expect(screen.getByText("eSewa payment didn't go through")).toBeInTheDocument();
    expect(screen.getByText(/order is saved/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /01-5551234/ })).toHaveAttribute("href", "tel:01-5551234");
    await userEvent.click(screen.getByRole("button", { name: "Pay with eSewa again" }));
    await waitFor(() => expect(submitted).toHaveLength(1));
    expect(JSON.parse((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body as string)).toEqual({ orderId: ID });
    expect(submitted[0].data).toEqual(FIELDS);
  });
  it("retry shows an error and stays when the server refuses", async () => {
    vi.stubGlobal("fetch", respond(503, { error: "unavailable" }));
    render(<OrderThanks lang="en" id={ID} payment="failed" pay={{ status: "failed" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with eSewa again" }));
    expect(await screen.findByText(/couldn't start the payment/i)).toBeInTheDocument();
    expect(submitted).toHaveLength(0);
  });
  it("retry says we're still confirming when the server answers pending, and points to contact at the attempt limit", async () => {
    vi.stubGlobal("fetch", respond(200, { pending: true }));
    const { unmount } = render(<OrderThanks lang="en" id={ID} payment="failed" pay={{ status: "pending" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with eSewa again" }));
    expect(await screen.findByText(/still confirming your earlier payment/i)).toBeInTheDocument();
    unmount();
    vi.stubGlobal("fetch", respond(409, { error: "too-many-attempts" }));
    render(<OrderThanks lang="en" id={ID} payment="failed" pay={{ status: "pending" }} />);
    await userEvent.click(screen.getByRole("button", { name: "Pay with eSewa again" }));
    expect(await screen.findByText(/too many payment attempts/i)).toBeInTheDocument();
    expect(submitted).toHaveLength(0);
  });
  it("renders nothing extra for non-eSewa orders", () => {
    render(<OrderThanks lang="en" id={ID} payment="failed" />);
    expect(screen.queryByText(/esewa/i)).toBeNull();
  });
});
