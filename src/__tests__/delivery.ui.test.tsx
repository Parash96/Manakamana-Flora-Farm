import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { toCatalog } from "@/shop/catalog";
import { nepalTomorrow } from "@/data/schemas";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/checkout",
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));
vi.mock("@/lib/openUrl", () => ({ isMobileDevice: () => false, reserveWindow: () => ({ go: vi.fn(), close: vi.fn() }), openUrl: vi.fn() }));
vi.mock("@/components/checkout/DeliveryMap", async () => ({ default: (await import("./deliveryPin")).FakeMap }));

import { dropPin, QUOTE } from "./deliveryPin";
import { ShopProviders } from "@/components/ShopProviders";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { cartStore } from "@/cart/cartStore";

const catalog = toCatalog([makeProduct()]);
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function setup(lang: "en" | "ne" = "en") {
  cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 2, unitPrice: 100 }]);
  const user = userEvent.setup();
  render(
    <ShopProviders lang={lang} catalog={catalog}>
      <CheckoutForm lang={lang} whatsapp="9779812345678" phone="01-5551234" />
    </ShopProviders>,
  );
  await user.type(await screen.findByLabelText(/full name|पूरा नाम/i), "Sita Sharma");
  await user.type(screen.getByLabelText(/phone|फोन/i), "9812345678");
  await user.type(screen.getByLabelText(/delivery address|डेलिभरी ठेगाना/i), "Chauthe 5");
  fireEvent.change(document.getElementById("co-deliveryDate")!, { target: { value: nepalTomorrow(new Date()) } });
  return user;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  push.mockClear();
  vi.unstubAllGlobals();
});

describe("checkout delivery", () => {
  it("does not load the map until asked; a pin shows vehicle, km, charge and an updated total", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await setup();
    expect(screen.queryByRole("button", { name: "drop-test-pin" })).toBeNull();
    await dropPin(user);
    expect(screen.getByText(/^By Bike/)).toHaveTextContent("4.2 km");
    // Subtotal 200 + charge 155
    expect(screen.getByText("Total")).toBeInTheDocument();
    expect(screen.getAllByText("Rs. 355").length).toBeGreaterThan(0);
  });

  it("will not place an order without a pin, and says why", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = await setup();
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/set your delivery location/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("outside Pokhara: clear message, no charge, order blocked", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = await setup();
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", (u: RequestInfo | URL, i?: RequestInit) => (String(u).includes("/delivery/quote") ? Promise.resolve(json(422, { error: "outside" })) : inner(u, i)));
    await user.click(screen.getByRole("button", { name: /set delivery location/i }));
    await user.click(await screen.findByRole("button", { name: "drop-test-pin" }));
    expect(await screen.findByRole("alert", undefined, { timeout: 3000 })).toHaveTextContent(/only inside Pokhara/i);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Nepali message when outside Pokhara", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await setup("ne");
    vi.stubGlobal("fetch", () => Promise.resolve(json(422, { error: "outside" })));
    await user.click(screen.getByRole("button", { name: /डेलिभरी स्थान छान्नुहोस्/ }));
    await user.click(await screen.findByRole("button", { name: "drop-test-pin" }));
    expect(await screen.findByRole("alert", undefined, { timeout: 3000 })).toHaveTextContent("पोखरा भित्र मात्र");
  });

  it("sends the pin and the shown fee with the order", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { id: "MFF-20261213-0001", message: "m", waUrl: null }));
    vi.stubGlobal("fetch", fetchMock);
    const user = await setup();
    await dropPin(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.pin).toEqual({ lat: 28.2096, lng: 83.9856 });
    expect(body.quotedFee).toBe(QUOTE.fee);
    expect(body.customer.area).toBe("Pokhara");
  });

  it("409 with a fresh quote: shows the new charge, keeps the cart, asks to confirm again", async () => {
    const fresh = { fee: 205, vehicle: "bike", reason: "Bike", distanceKm: 6.2, lat: 28.2, lng: 83.9, routed: false };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(409, { deliveryQuote: fresh })));
    const user = await setup();
    await dropPin(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByText(/delivery charge changed/i)).toBeInTheDocument();
    expect(screen.getAllByText("Rs. 405").length).toBeGreaterThan(0);
    expect(push).not.toHaveBeenCalled();
    expect(cartStore.load()).toHaveLength(1);
    expect(screen.queryByText(/not confirmed/i)).toBeNull(); // not the "order failed" fallback
  });

  it("422 pin outside from the order shows the outside message, not the failure fallback", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(422, { errors: { pin: "outside" } })));
    const user = await setup();
    await dropPin(user);
    await user.click(screen.getByRole("button", { name: /place order/i }));
    expect(await screen.findByText(/only inside Pokhara/i)).toBeInTheDocument();
    expect(screen.queryByText(/not confirmed/i)).toBeNull();
  });

  it("denied geolocation shows a message and the map stays usable", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await setup();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: (_ok: unknown, err: (e: { code: number }) => void) => err({ code: 1 }) },
    });
    await user.click(screen.getByRole("button", { name: /use my location/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/blocked/i);
    expect(screen.getByRole("button", { name: "drop-test-pin" })).toBeInTheDocument();
  });
});

import { DeliveryRates } from "@/app/admin/_components/DeliveryRates";
import { SizesEditor, rowsFromOptions } from "@/app/admin/_components/SizesEditor";

describe("admin delivery controls", () => {
  it("edits the four rates as whole numbers", async () => {
    const onChange = vi.fn();
    render(<DeliveryRates value={{ bike: { base: 50, perKm: 25 }, car: { base: 150, perKm: 60 } }} onChange={onChange} />);
    expect(screen.getByLabelText("Car charge per km (Rs.)")).toHaveValue("60");
    fireEvent.change(screen.getByLabelText("Bike base charge (Rs.)"), { target: { value: "70x" } });
    expect(onChange).toHaveBeenCalledWith({ bike: { base: 70, perKm: 25 }, car: { base: 150, perKm: 60 } });
  });
  it("size rows carry the load tag and offer a select per size", () => {
    const rows = rowsFromOptions([{ key: "a", label: { en: "25 kg", ne: "" }, price: 5, inStock: true, load: "heavy" }], true);
    expect(rows[0].load).toBe("heavy");
    const onChange = vi.fn();
    render(<SizesEditor rows={rows} onChange={onChange} />);
    const sel = screen.getByLabelText("Size 1 delivery load");
    expect(sel).toHaveValue("heavy");
    fireEvent.change(sel, { target: { value: "none" } });
    expect(onChange.mock.calls[0][0][0].load).toBe("none");
  });
});

describe("quote rate limit", () => {
  it("a 429 keeps the last quote and shows the try-again message", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = await setup();
    await dropPin(user);
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", (u: RequestInfo | URL, i?: RequestInit) => (String(u).includes("/delivery/quote") ? Promise.resolve(json(429, { error: "too-many" })) : inner(u, i)));
    // dropPin picks the same pin; change it via a second pick at another spot by remounting the pick button handler is fixed, so use the location button
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 28.22, longitude: 83.99 } }) },
    });
    await user.click(screen.getByRole("button", { name: /use my location/i }));
    expect(await screen.findByRole("alert", undefined, { timeout: 3000 })).toHaveTextContent(/try again in a moment/i);
    expect(screen.getByText(/^By Bike/)).toBeInTheDocument();
    expect(screen.getAllByText("Rs. 155").length).toBeGreaterThan(0);
  });
});
