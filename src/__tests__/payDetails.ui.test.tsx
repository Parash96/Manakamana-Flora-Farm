import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import { nepalTomorrow } from "@/data/schemas";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/checkout",
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));
const reserve = vi.fn(() => ({ go: vi.fn(), close: vi.fn() }));
vi.mock("@/lib/openUrl", () => ({ isMobileDevice: () => false, reserveWindow: () => reserve(), openUrl: vi.fn() }));

vi.mock("@/components/checkout/DeliveryMap", async () => ({ default: (await import("./deliveryPin")).FakeMap }));
import { dropPin } from "./deliveryPin";
import { ShopProviders } from "@/components/ShopProviders";
import { CheckoutForm, type PayModes } from "@/components/checkout/CheckoutForm";
import { OrderThanks } from "@/components/checkout/OrderThanks";
import { cartStore } from "@/cart/cartStore";
import { manualPayFor } from "@/lib/paymentMode";
import type { ManualPayments } from "@/data/types";

const ID = "MFF-20261219-0007";
const payments: ManualPayments = {
  bank: { show: true, bankName: "Nabil Bank", accountName: "Plant House", accountNumber: "0123456789", branch: "Pokhara", qrUrl: "/uploads/qr-bank-1-960.webp" },
  esewa: { show: true, id: "9800000000", name: "Parash G", qrUrl: "/uploads/qr-esewa-1-960.webp" },
};
const catalog = toCatalog([makeProduct()]);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  reserve.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("order page manual payment block", () => {
  it("bank transfer: details, total, order id remark, QR alt text (en)", () => {
    render(<OrderThanks lang="en" id={ID} manual={manualPayFor("Bank Transfer", payments)!} subtotal={1500} />);
    const box = screen.getByTestId("manual-pay");
    expect(box).toHaveTextContent("Pay by bank transfer");
    expect(box).toHaveTextContent("Nabil Bank");
    expect(box).toHaveTextContent("0123456789");
    expect(box).toHaveTextContent("Pay Rs. 1,500 for the plants now. Delivery is charged by distance and paid separately.");
    expect(box).toHaveTextContent(`Use your order ID ${ID} as the payment remark. We'll confirm once received.`);
    expect(screen.getByAltText("Bank payment QR for Plant House Manakamana Nursery")).toHaveAttribute("src", "/uploads/qr-bank-1-960.webp");
  });

  it("manual eSewa in Nepali shows the eSewa ID block and no online banner", () => {
    render(<OrderThanks lang="ne" id={ID} manual={manualPayFor("eSewa", payments)!} subtotal={200} />);
    expect(screen.getByTestId("manual-pay")).toHaveTextContent("9800000000");
    expect(screen.getByTestId("manual-pay")).toHaveTextContent("हाम्रो eSewa मा भुक्तानी गर्नुहोस्");
    expect(screen.getByAltText("प्लान्ट हाउस मनकामना नर्सरीको eSewa QR")).toBeInTheDocument();
    expect(screen.queryByTestId("pay-banner-pending")).toBeNull();
    expect(screen.queryByText(/pay with esewa again/i)).toBeNull();
  });

  it("falls back to today's text when the owner has no details to show", () => {
    render(<OrderThanks lang="en" id={ID} manual="fallback" subtotal={200} />);
    expect(screen.getByTestId("manual-pay-fallback")).toHaveTextContent(/payment details on WhatsApp/i);
    expect(screen.queryByTestId("manual-pay")).toBeNull();
  });

  it("copies the account number with visible feedback", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(<OrderThanks lang="en" id={ID} manual={manualPayFor("Bank Transfer", payments)!} subtotal={200} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy Account number" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("0123456789"));
    expect(await screen.findByRole("button", { name: "Copy Account number" })).toHaveTextContent("Copied");
  });

  it("falls back to execCommand when navigator.clipboard is missing, and says so when that fails too", async () => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: undefined });
    const exec = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { value: exec, configurable: true });
    render(<OrderThanks lang="en" id={ID} manual={manualPayFor("Bank Transfer", payments)!} subtotal={200} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy Account number" }));
    await waitFor(() => expect(exec).toHaveBeenCalledWith("copy"));
    expect(await screen.findByText("Copied", { selector: "button" })).toBeInTheDocument();
    exec.mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Copy Account number" }));
    expect(await screen.findByText(/couldn't copy/i)).toBeInTheDocument();
  });

  it("QR opens in a dialog, Escape closes it and focus returns to the QR button", async () => {
    const user = userEvent.setup();
    render(<OrderThanks lang="en" id={ID} manual={manualPayFor("eSewa", payments)!} subtotal={200} />);
    const trigger = screen.getByRole("button", { name: /enlarge/i });
    await user.click(trigger);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).toHaveFocus();
  });
});

describe("checkout payment option copy", () => {
  const modes = (over: Partial<PayModes>): PayModes => ({ "Cash on Delivery": "cod", eSewa: "online", "Bank Transfer": "whatsapp", ...over });
  const optionTexts = () => screen.getAllByRole("option").map((o) => o.textContent);

  it("labels online vs manual from the server-derived modes", async () => {
    cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 1, unitPrice: 100 }]);
    render(
      <ShopProviders lang="en" catalog={catalog}>
        <CheckoutForm lang="en" whatsapp="9779812345678" phone="01-5551234" modes={modes({ eSewa: "manual", "Bank Transfer": "manual" })} />
      </ShopProviders>,
    );
    await screen.findByLabelText(/full name/i);
    expect(optionTexts()).toContain("eSewa (pay to our eSewa ID)");
    expect(optionTexts()).toContain("Bank transfer / Mobile banking (scan QR)");
    expect(optionTexts().join()).not.toMatch(/khalti/i);
  });

  it("online eSewa says so", async () => {
    cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 1, unitPrice: 100 }]);
    render(
      <ShopProviders lang="en" catalog={catalog}>
        <CheckoutForm lang="en" whatsapp="9779812345678" phone="01-5551234" modes={modes({})} />
      </ShopProviders>,
    );
    await screen.findByLabelText(/full name/i);
    expect(optionTexts()).toContain("eSewa (pay online)");
  });

  it("a manual eSewa order opens WhatsApp like any order and goes to its order page without ?payment=unavailable", async () => {
    cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 }]);
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: ID, message: "m", waUrl: "https://wa.me/9779812345678?text=x" }), { status: 201, headers: { "content-type": "application/json" } })));
    render(
      <ShopProviders lang="en" catalog={catalog}>
        <CheckoutForm lang="en" whatsapp="9779812345678" phone="01-5551234" modes={modes({ eSewa: "manual" })} />
      </ShopProviders>,
    );
    await user.type(await screen.findByLabelText(/full name/i), "Sita Sharma");
    await user.type(screen.getByLabelText(/phone/i), "9812345678");
    await user.type(screen.getByLabelText(/delivery address/i), "Chauthe 5");
    fireEvent.change(screen.getByLabelText(/preferred delivery date/i), { target: { value: nepalTomorrow(new Date()) } });
    await user.selectOptions(screen.getByLabelText(/payment method/i), "eSewa");
    await dropPin(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith(`/order/${ID}`));
    expect(reserve).toHaveBeenCalled();
  });
});
