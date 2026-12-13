import { act, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { __setStoreForTests, type DataStore } from "@/data/store";
import { CATEGORIES, type Product, type Settings } from "@/data/types";
import { dict } from "@/i18n/dict";
import { __recordFallbacks } from "@/i18n/t";
import { toCatalog } from "@/shop/catalog";
import { buildSearchIndex } from "@/search/index";

vi.mock("next/navigation", () => ({
  usePathname: () => "/ne",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("notFound");
  },
}));

import { ShopProviders } from "@/components/ShopProviders";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { ChatWidget } from "@/chat/ChatWidget";
import Home from "@/app/[lang]/page";
import ShopPage from "@/app/[lang]/shop/page";
import CategoryPage from "@/app/[lang]/shop/[category]/page";
import PlantPage from "@/app/[lang]/plants/[slug]/page";
import AboutPage from "@/app/[lang]/about/page";
import ContactPage from "@/app/[lang]/contact/page";
import CreditsPage from "@/app/[lang]/credits/page";
import CartPage from "@/app/[lang]/cart/page";
import CheckoutPage from "@/app/[lang]/checkout/page";
import WishlistPage from "@/app/[lang]/wishlist/page";
import OrderPage from "@/app/[lang]/order/[id]/page";

const products: Product[] = CATEGORIES.map((c, i) =>
  makeProduct({
    id: `p-${c}`,
    slug: `plant-${c}`,
    name: `Plant ${c}`,
    category: c,
    subcategory: c === "seasonal" ? "winter" : null,
    featured: i < 2,
    plantOfTheMonth: c === "indoor",
    images: [{ url: `/img/products/plant-${c}-960.webp`, alt: `A ${c} plant` }],
  }),
);
const settings: Settings = {
  ...defaultSettings(),
  phone: "9812345678",
  whatsapp: "9812345678",
  email: "hello@example.com",
  hours: { en: "Daily 8am to 5pm", ne: "दैनिक बिहान ८ देखि साँझ ५" },
  offer: { enabled: true, text: { en: "Winter sale", ne: "जाडोको छुट" } },
};

let fallbacks: string[] = [];
beforeEach(() => {
  localStorage.clear();
  fallbacks = [];
  __recordFallbacks((lang, key) => fallbacks.push(`${lang}:${key}`));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
  __setStoreForTests({
    listProducts: async () => products,
    getProduct: async (slug: string) => products.find((p) => p.slug === slug) ?? null,
    getSettings: async () => settings,
  } as unknown as DataStore);
});
afterEach(() => {
  __recordFallbacks(null);
  __setStoreForTests(undefined);
  vi.unstubAllGlobals();
});

const lang = "ne" as const;
const params = <T extends object>(p: T) => ({ params: Promise.resolve({ lang, ...p }), searchParams: Promise.resolve({}) });

type Page = (props: never) => Promise<ReactElement> | ReactElement;
async function renderNe(page: Page, extra: object = {}) {
  const ui = await (page as (p: unknown) => Promise<ReactElement>)(params(extra));
  await act(async () => {
    render(
      <ShopProviders lang={lang} catalog={toCatalog(products)}>
        {ui}
      </ShopProviders>,
    );
  });
}

describe("Nepali coverage", () => {
  const pages: Array<[string, Page, object]> = [
    ["home", Home as Page, {}],
    ["shop", ShopPage as Page, {}],
    ...CATEGORIES.map((c): [string, Page, object] => [`shop/${c}`, CategoryPage as Page, { category: c }]),
    ["plant", PlantPage as Page, { slug: "plant-indoor" }],
    ["about", AboutPage as Page, {}],
    ["contact", ContactPage as Page, {}],
    ["credits", CreditsPage as Page, {}],
    ["cart", CartPage as Page, {}],
    ["checkout", CheckoutPage as Page, {}],
    ["wishlist", WishlistPage as Page, {}],
    ["order", OrderPage as Page, { id: "MFF-20260101-0001" }],
  ];

  it.each(pages)("%s renders in ne without falling back to English", async (_name, page, extra) => {
    await renderNe(page, extra);
    expect(fallbacks).toEqual([]);
  });

  it("the shell (header, footer, cart drawer, chat) renders in ne without fallbacks", async () => {
    await act(async () => {
      render(
        <ShopProviders lang={lang} catalog={toCatalog(products)}>
          <Header lang={lang} searchIndex={buildSearchIndex(products)} />
          <Footer lang={lang} settings={settings} />
          <CartDrawer lang={lang} />
          <ChatWidget lang={lang} settings={settings} catalog={toCatalog(products)} searchIndex={buildSearchIndex(products)} />
        </ShopProviders>,
      );
    });
    expect(fallbacks).toEqual([]);
  });

  it("every Nepali string exists, and differs from English unless it is a name or a payment brand", () => {
    const same = new Set([
      "pay.esewa",
      "pay.khalti",
      "common.currency",
    ]);
    const empty: string[] = [];
    const untranslated: string[] = [];
    for (const key of Object.keys(dict.en) as Array<keyof typeof dict.en>) {
      const ne = dict.ne[key];
      if (!ne?.trim()) empty.push(key);
      else if (ne === dict.en[key] && !same.has(key)) untranslated.push(key);
    }
    expect(empty).toEqual([]);
    expect(untranslated).toEqual([]);
  });
});
