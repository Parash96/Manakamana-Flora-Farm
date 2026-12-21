import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/checkout/DeliveryMap", async () => ({ default: (await import("./deliveryPin")).FakeMap }));
vi.mock("@/app/admin/customerActions", () => ({ sendCustomerReset: vi.fn(async () => ({ ok: true })) }));

import { AccountLink } from "@/components/AccountLink";
import { CustomersList } from "@/app/admin/_components/CustomersList";
import { NAV } from "@/app/admin/_components/Sidebar";
import { OrderList } from "@/components/account/OrderList";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { ShopProviders } from "@/components/ShopProviders";
import { toCatalog } from "@/shop/catalog";
import { makeProduct } from "./fixtures";
import { sendCustomerReset } from "@/app/admin/customerActions";
import { cartStore } from "@/cart/cartStore";
import userEvent from "@testing-library/user-event";

const clearCookies = () => document.cookie.split(";").forEach((c) => (document.cookie = `${c.split("=")[0].trim()}=;max-age=0;path=/`));
beforeEach(clearCookies);
afterEach(clearCookies);

describe("header account link", () => {
  it("logged out: 'Log in' pointing at the login page, EN and NE", () => {
    const { unmount } = render(<AccountLink lang="en" />);
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/account/login");
    unmount();
    render(<AccountLink lang="ne" />);
    expect(screen.getByRole("link", { name: "लगइन" })).toHaveAttribute("href", "/ne/account/login");
  });
  it("shows 'My account' once the hint cookie (no personal data) is present, without any request", async () => {
    document.cookie = "mff_acct=1; path=/";
    render(<AccountLink lang="en" />);
    await waitFor(() => expect(screen.getByRole("link", { name: "My account" })).toHaveAttribute("href", "/account"));
  });
});

describe("pages that must stay static never read the session", () => {
  const src = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");
  it.each(["src/app/[lang]/layout.tsx", "src/components/Header.tsx", "src/components/AccountLink.tsx", "src/app/[lang]/page.tsx", "src/proxy.ts"])("%s", (file) => {
    const code = src(file);
    expect(code).not.toMatch(/customerSession|getCustomer|cookies\(\)|next\/headers/);
  });
  it("account pages are dynamic (never cached or prerendered)", () => {
    for (const page of ["", "login", "signup", "forgot", "reset", "verify"]) {
      expect(src(`src/app/[lang]/account/${page ? `${page}/` : ""}page.tsx`)).toContain('export const dynamic = "force-dynamic"');
    }
  });
  it("the reset and verify pages never leak the token through Referer or get indexed", () => {
    for (const page of ["reset", "verify"]) {
      const code = src(`src/app/[lang]/account/${page}/page.tsx`);
      expect(code).toContain('referrer: "no-referrer"');
      expect(code).toContain("index: false");
    }
  });
});

describe("My orders", () => {
  const order = { id: "MFF-20261222-0001", createdAt: "2026-12-22T05:00:00Z", status: "confirmed" as const, payment: "Cash on Delivery" as const, paid: false, items: [{ name: "Rose", optionLabel: "Big pot", qty: 2, lineTotal: 600 }], subtotal: 600, deliveryFee: 150, total: 750 };
  it("lists number, items, total incl. delivery, statuses and a link to the order page (EN)", () => {
    render(<OrderList orders={[order]} lang="en" />);
    expect(screen.getByText("Order MFF-20261222-0001")).toBeInTheDocument();
    expect(screen.getByText("Confirmed")).toBeInTheDocument();
    expect(screen.getByText("Not paid yet")).toBeInTheDocument();
    expect(screen.getByText("Rs. 750")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View order" })).toHaveAttribute("href", "/order/MFF-20261222-0001");
  });
  it("Nepali", () => {
    render(<OrderList orders={[order]} lang="ne" />);
    expect(screen.getByRole("link", { name: "अर्डर हेर्नुहोस्" })).toHaveAttribute("href", "/ne/order/MFF-20261222-0001");
  });
  it("empty state", () => {
    render(<OrderList orders={[]} lang="en" />);
    expect(screen.getByText(/No orders yet/)).toBeInTheDocument();
  });
});

describe("checkout pre-fill", () => {
  beforeEach(() => {
    localStorage.clear();
    cartStore.save([{ productId: "p1", slug: "rose", optionKey: "bag-small", qty: 1, unitPrice: 100 }]);
  });
  const wrap = (account: { email: string; name: string; phone: string } | null) => (
    <ShopProviders lang="en" catalog={toCatalog([makeProduct()])}>
      <CheckoutForm lang="en" whatsapp="9779800000000" phone="9800000000" account={account} />
    </ShopProviders>
  );
  it("a logged-in customer gets name, phone and email filled in, with a note", () => {
    render(wrap({ email: "sita@example.com", name: "Sita Rai", phone: "+9779812345678" }));
    expect(screen.getByLabelText(/full name/i)).toHaveValue("Sita Rai");
    expect(screen.getByLabelText(/phone/i)).toHaveValue("+9779812345678");
    expect(screen.getByLabelText(/Email/i)).toHaveValue("sita@example.com");
    expect(screen.getByTestId("checkout-account")).toHaveTextContent("sita@example.com");
  });
  it("a guest sees the form exactly as before: empty fields, no account note", () => {
    render(wrap(null));
    expect(screen.getByLabelText(/full name/i)).toHaveValue("");
    expect(screen.queryByTestId("checkout-account")).toBeNull();
  });
});

describe("admin customers", () => {
  const rows = [
    { id: "C1", email: "sita@example.com", name: "Sita", phone: "+9779812345678", verified: true, google: false, orders: 3, createdAt: "2026-12-20T00:00:00Z" },
    { id: "C2", email: "g@example.com", name: "Gita", phone: "", verified: false, google: true, orders: 0, createdAt: "2026-12-21T00:00:00Z" },
  ];
  it("lists email, name, phone, verified, orders count, created", () => {
    render(<CustomersList customers={rows} />);
    expect(screen.getByText("sita@example.com")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2026-12-20")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Send reset email" })).toHaveLength(2);
  });
  it("Send reset email calls the admin action for that customer", async () => {
    render(<CustomersList customers={rows} />);
    await userEvent.click(screen.getAllByRole("button", { name: "Send reset email" })[1]);
    expect(sendCustomerReset).toHaveBeenCalledWith("C2");
    expect(await screen.findByText("Reset email sent.")).toBeInTheDocument();
  });
  it("is in the sidebar", () => {
    expect(NAV.some((n) => n.href === "/admin/customers" && n.label === "Customers")).toBe(true);
  });
});
