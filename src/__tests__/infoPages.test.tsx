import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { __setStoreForTests, type DataStore } from "@/data/store";
import type { Settings } from "@/data/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/contact",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  notFound: () => {
    throw new Error("notFound");
  },
}));
const openChat = vi.fn();
vi.mock("@/chat/chatBus", () => ({ openChat: (d: unknown) => openChat(d), onOpenChat: () => () => {} }));

import ContactPage from "@/app/[lang]/contact/page";
import CreditsPage from "@/app/[lang]/credits/page";
import AboutPage from "@/app/[lang]/about/page";

let observed: Element[] = [];
let fire: (() => void) | null = null;
beforeEach(() => {
  observed = [];
  fire = null;
  openChat.mockClear();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IntersectionObserverCallback) {
        fire = () => cb([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      observe(el: Element) {
        observed.push(el);
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
});
afterEach(() => {
  __setStoreForTests(undefined);
  vi.unstubAllGlobals();
});

const products = [
  makeProduct({ id: "bougainvillea", slug: "bougainvillea", name: "Bougainvillea", localName: "बोगनभेलिया" }),
  makeProduct({ id: "hibiscus", slug: "hibiscus", name: "Hibiscus", images: [{ url: "/img/products/hibiscus-960.webp", alt: "A hibiscus flower" }] }),
];
const stub = (s: Partial<Settings>) =>
  __setStoreForTests({ getSettings: async () => ({ ...defaultSettings(), ...s }), listProducts: async () => products } as unknown as DataStore);

async function show(page: unknown, lang: "en" | "ne" = "en") {
  const ui = await (page as (p: unknown) => Promise<ReactElement>)({ params: Promise.resolve({ lang }), searchParams: Promise.resolve({}) });
  await act(async () => {
    render(ui);
  });
}

describe("contact page", () => {
  it("shows only the address while phone, WhatsApp, email and hours are blank", async () => {
    stub({});
    await show(ContactPage);
    expect(screen.getByText(/Hattigauda/)).toBeInTheDocument();
    for (const label of [/^Phone$/, /^WhatsApp$/, /^Email$/, /Opening hours/]) expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByRole("link", { name: /@/ })).toBeNull();
  });

  it("shows each line once set, with working links", async () => {
    stub({ phone: "9812345678", whatsapp: "9812345678", email: "hi@example.com", hours: { en: "Daily 8-5", ne: "" } });
    await show(ContactPage);
    expect(screen.getByRole("link", { name: "9812345678" })).toHaveAttribute("href", "tel:9812345678");
    expect(screen.getByRole("link", { name: /Chat on WhatsApp/ })).toHaveAttribute("href", "https://wa.me/9779812345678");
    expect(screen.getByRole("link", { name: "hi@example.com" })).toHaveAttribute("href", "mailto:hi@example.com");
    expect(screen.getByText("Daily 8-5")).toBeInTheDocument();
  });

  it("loads the map iframe only when it nears the viewport, and opens the chat on request", async () => {
    stub({});
    await show(ContactPage);
    expect(document.querySelector("iframe")).toBeNull();
    expect(observed.length).toBeGreaterThan(0);
    await act(async () => fire?.());
    expect(document.querySelector("iframe")?.getAttribute("src")).toContain("Hattigauda");
    await userEvent.click(screen.getByRole("button", { name: "Chat with us" }));
    expect(openChat).toHaveBeenCalledOnce();
  });
});

describe("credits page", () => {
  it("lists author, licence link and source for each credited photo, plus the fonts", async () => {
    stub({});
    await show(CreditsPage);
    const row = screen.getByRole("row", { name: /Bougainvillea/ });
    expect(within(row).getByText("Vitaium")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0");
    expect(within(row).getByRole("link", { name: /Wikimedia Commons/ })).toHaveAttribute("href", expect.stringContaining("commons.wikimedia.org"));
    // The five home-page category photos are credited too.
    const cat = screen.getByRole("row", { name: /Perennials \(home page category photo\)/ });
    expect(within(cat).getByText("Wilfredo Rodríguez (Wilfredor)")).toBeInTheDocument();
    expect(within(cat).getByRole("link", { name: "CC0" })).toBeInTheDocument();
    expect(screen.getAllByRole("row", { name: /home page category photo/ })).toHaveLength(5);
    // CC BY-SA: say the photos were adapted; titles without the "File:" prefix.
    expect(screen.getByText(/resized and cropped/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("File:");
    expect(screen.getByRole("link", { name: /Fraunces/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Mukta/ })).toBeInTheDocument();
  });
});

describe("about page", () => {
  it("names Hattigauda, lists the five categories and says the photos are stand-ins", async () => {
    stub({});
    await show(AboutPage);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/Hattigauda, Kathmandu/);
    for (const name of ["Perennials", "Seasonal flowers", "Indoor & ornamentals", "Fruit plants", "Pots & supplies"]) {
      expect(screen.getByRole("link", { name: new RegExp(`Browse ${name.replace(/[&]/g, "\\$&")}`) })).toBeInTheDocument();
    }
    expect(screen.getByText(/stand-ins/)).toBeInTheDocument();
  });
});
