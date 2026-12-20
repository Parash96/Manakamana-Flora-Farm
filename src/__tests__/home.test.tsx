import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { __setStoreForTests, type DataStore } from "@/data/store";
import { CATEGORIES, type Product, type Settings } from "@/data/types";
import { toCatalog } from "@/shop/catalog";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { ShopProviders } from "@/components/ShopProviders";
import Home, { generateMetadata } from "@/app/[lang]/page";

/** One plant per category (with a photo), two of them featured, one Plant of the Month. */
function catalog(): Product[] {
  return CATEGORIES.map((c, i) =>
    makeProduct({
      id: `p-${c}`,
      slug: `plant-${c}`,
      name: `Plant ${c}`,
      category: c,
      featured: i < 2,
      plantOfTheMonth: c === "indoor",
      images: [{ url: `/img/products/plant-${c}-960.webp`, alt: `A ${c} plant` }],
    }),
  );
}

function stubStore(products: Product[], settings: Settings) {
  const store = {
    listProducts: async (f?: { featured?: boolean }) =>
      f?.featured === undefined ? products : products.filter((p) => p.featured === f.featured),
    getSettings: async () => settings,
  } as unknown as DataStore;
  __setStoreForTests(store);
}

async function renderHome(opts: { lang?: "en" | "ne"; products?: Product[]; settings?: Partial<Settings> } = {}) {
  const lang = opts.lang ?? "en";
  const products = opts.products ?? catalog();
  stubStore(products, { ...defaultSettings(), ...opts.settings });
  const ui = await Home({ params: Promise.resolve({ lang }) } as Parameters<typeof Home>[0]);
  return render(
    <ShopProviders lang={lang} catalog={toCatalog(products)}>
      {ui}
    </ShopProviders>,
  );
}

let observers: Array<{ cb: IntersectionObserverCallback; els: Element[] }> = [];
beforeEach(() => {
  localStorage.clear();
  observers = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private rec: { cb: IntersectionObserverCallback; els: Element[] };
      constructor(cb: IntersectionObserverCallback) {
        this.rec = { cb, els: [] };
        observers.push(this.rec);
      }
      observe(el: Element) {
        this.rec.els.push(el);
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

describe("home page", () => {
  it("renders the hero copy and localised CTAs", async () => {
    await renderHome();
    expect(screen.getByRole("heading", { level: 1, name: "Grow Something Beautiful" })).toBeInTheDocument();
    expect(
      screen.getByText("Perennials, seasonal flowers, ornamentals & fruit plants — nurtured in Chauthe, Pokhara."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shop Plants" })).toHaveAttribute("href", "/shop");
    expect(screen.getByRole("link", { name: "Visit the Nursery" })).toHaveAttribute("href", "/contact");
  });

  it("localises the CTAs on /ne", async () => {
    await renderHome({ lang: "ne" });
    expect(screen.getByRole("heading", { level: 1, name: "केही सुन्दर उमार्नुहोस्" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "बिरुवा किन्नुहोस्" })).toHaveAttribute("href", "/ne/shop");
    expect(screen.getByRole("link", { name: "नर्सरी घुम्न आउनुहोस्" })).toHaveAttribute("href", "/ne/contact");
  });

  it("shows the orchid poster in each hero box (desktop 1200, phone 600)", async () => {
    const { container } = await renderHome();
    const srcs = [...container.querySelectorAll<HTMLImageElement>("section img")].map((i) => i.getAttribute("src"));
    expect(srcs).toContain("/hero/orchid-poster-1200.webp");
    expect(srcs).toContain("/hero/orchid-poster-600.webp");
  });

  it("renders the category ring as a list of five links, each to its category with its own photo", async () => {
    await renderHome();
    const ring = screen.getByRole("region", { name: "What are you looking for?" });
    const list = within(ring).getByRole("list", { name: "Plant categories" });
    const links = within(list).getAllByRole("link");
    expect(links).toHaveLength(5);
    expect(links.map((a) => a.getAttribute("href"))).toEqual(CATEGORIES.map((c) => `/shop/${c}`));
    links.forEach((a, i) => {
      expect(decodeURIComponent(a.querySelector("img")!.getAttribute("src")!)).toContain(`/img/categories/${CATEGORIES[i]}-`);
    });
    expect(within(links[0]).getByRole("heading", { level: 3, name: "Perennials" })).toBeInTheDocument();
    expect(within(links[0]).getByText("Shop Perennials")).toBeInTheDocument();
    expect(within(links[4]).getByText("Pots, potting mix, compost and hand tools.")).toBeInTheDocument();
  });

  it("localises the category ring on /ne", async () => {
    await renderHome({ lang: "ne" });
    const ring = screen.getByRole("region", { name: "तपाईं के खोज्दै हुनुहुन्छ?" });
    const links = within(ring).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(CATEGORIES.map((c) => `/ne/shop/${c}`));
    expect(within(links[0]).getByText(/किन्नुहोस्$/)).toBeInTheDocument();
  });

  it("keeps the static grid (no ring, no jump list) under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = await renderHome();
    const section = container.querySelector("section.mff-ring")!;
    expect(section).toHaveAttribute("data-mode", "static");
    expect(section.querySelector(".mff-ring-list")).toBeNull();
    expect(section.querySelectorAll("a")).toHaveLength(5);
  });

  it("turns into the 3D ring when motion is allowed, with a mouse-only jump list", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("fine"), media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = await renderHome();
    const section = container.querySelector("section.mff-ring")!;
    expect(section).toHaveAttribute("data-mode", "ring");
    const jump = section.querySelector(".mff-ring-list")!;
    expect(jump).toHaveAttribute("aria-hidden", "true");
    const buttons = jump.querySelectorAll("button");
    expect(buttons).toHaveLength(5);
    buttons.forEach((b) => expect(b).toHaveAttribute("tabindex", "-1"));
    expect(buttons[0]).toHaveAttribute("data-on", "1");
    // Screen readers still get exactly the five links.
    expect(within(screen.getByRole("list", { name: "Plant categories" })).getAllByRole("link")).toHaveLength(5);
  });

  it("turns one card per wheel gesture while the pointer is over the ring, and lets the page go past the last card", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("fine"), media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = await renderHome();
    const section = container.querySelector<HTMLElement>("section.mff-ring")!;
    const wheel = (dy: number, t: number) => {
      const e = new WheelEvent("wheel", { deltaY: dy, bubbles: true, cancelable: true });
      Object.defineProperty(e, "timeStamp", { value: t });
      act(() => {
        section.querySelector(".mff-ring-view")!.dispatchEvent(e);
      });
      return e;
    };
    const first = wheel(100, 1000);
    expect(first.defaultPrevented).toBe(true);
    expect(section).toHaveAttribute("data-active", CATEGORIES[1]);
    // More deltas from the same gesture are swallowed, not turned.
    expect(wheel(100, 1050).defaultPrevented).toBe(true);
    expect(section).toHaveAttribute("data-active", CATEGORIES[1]);
    for (let i = 0; i < 3; i++) wheel(100, 3000 + i * 1000);
    expect(section).toHaveAttribute("data-active", CATEGORIES[4]);
    // Last card: the next downward gesture is the page's.
    expect(wheel(100, 9000).defaultPrevented).toBe(false);
    expect(section).toHaveAttribute("data-active", CATEGORIES[4]);
  });

  it("turns with the arrow keys and from the jump list; cards stay plain links", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("fine"), media: q, addEventListener() {}, removeEventListener() {} }));
    const { container } = await renderHome();
    const section = container.querySelector<HTMLElement>("section.mff-ring")!;
    const cards = section.querySelectorAll<HTMLAnchorElement>("a.mff-ring-card");
    act(() => {
      cards[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(section).toHaveAttribute("data-active", CATEGORIES[1]);
    act(() => {
      cards[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    });
    expect(section).toHaveAttribute("data-active", CATEGORIES[0]);
    act(() => {
      section.querySelectorAll<HTMLButtonElement>(".mff-ring-list button")[3].click();
    });
    expect(section).toHaveAttribute("data-active", CATEGORIES[3]);
    // A click on any card (front or side) is left alone, so the link navigates.
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    cards[2].addEventListener("click", (e) => e.preventDefault(), { once: true }); // keep jsdom from navigating
    cards[2].dispatchEvent(click);
    expect(cards[2].getAttribute("href")).toBe(`/shop/${CATEGORIES[2]}`);
  });

  it("orders the home sections: hero, categories, featured, plant of the day, offer, why us, testimonials, visit us", async () => {
    await renderHome({
      settings: {
        offer: { enabled: true, text: { en: "Dashain sale", ne: "दशैं छुट" } },
        testimonials: [{ id: "t1", name: "Sita", text: { en: "Lovely roses.", ne: "राम्रा गुलाफ।" } }],
      },
    });
    const names = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label") ?? document.getElementById(r.getAttribute("aria-labelledby")!)?.textContent);
    expect(names).toEqual([
      "Grow Something Beautiful",
      "What are you looking for?",
      "Featured plants",
      "Plant of the Day",
      "Seasonal offer",
      "Why Plant House Manakamana Nursery",
      "What customers say",
      "Visit us",
    ]);
  });

  it("renders featured product cards", async () => {
    await renderHome();
    const featured = screen.getByRole("region", { name: "Featured plants" });
    // Featured plants first, then the rest of the shop (5 plants: all fit in the first 15).
    const names = within(featured).getAllByRole("article").map((a) => a.querySelector("h3, h2")?.textContent);
    expect(names.slice(0, 2)).toEqual(["Plant perennials", "Plant seasonal"]);
    expect(within(featured).getAllByRole("article")).toHaveLength(5);
    expect(within(featured).getByRole("link", { name: "Plant perennials" })).toHaveAttribute("href", "/plants/plant-perennials");
    expect(within(featured).queryByRole("button", { name: "See more plants" })).not.toBeInTheDocument();
  });

  it("shows the owner's pinned plant as Plant of the Day (no countdown: it stays until unpinned)", async () => {
    await renderHome();
    const potd = screen.getByRole("region", { name: "Plant of the Day" });
    expect(within(potd).getByText("Plant indoor")).toBeInTheDocument();
    expect(within(potd).queryByText(/New plant in/)).toBeNull();
  });

  it("picks a daily plant (in stock, with a photo, not supplies) when none is pinned", async () => {
    await renderHome({ products: catalog().map((p) => ({ ...p, plantOfTheMonth: false })) });
    const potd = screen.getByRole("region", { name: "Plant of the Day" });
    const name = within(potd).getByRole("heading", { level: 3 }).textContent;
    expect(name).toMatch(/^Plant (perennials|seasonal|indoor|fruit)$/);
    expect(within(potd).getByText(/^New plant in \d+h \d+m$/)).toBeInTheDocument();
  });

  it("localises Plant of the Day on /ne", async () => {
    await renderHome({ lang: "ne", products: catalog().map((p) => ({ ...p, plantOfTheMonth: false })) });
    const potd = screen.getByRole("region", { name: "आजको बिरुवा" });
    expect(within(potd).getByText(/^नयाँ बिरुवा .+ घण्टा .+ मिनेटमा$/)).toBeInTheDocument();
  });

  it("hides the offer banner when disabled, shows it when enabled", async () => {
    const { unmount } = await renderHome({ settings: { offer: { enabled: false, text: { en: "Dashain sale", ne: "दशैं छुट" } } } });
    expect(screen.queryByText("Dashain sale")).toBeNull();
    unmount();
    await renderHome({ settings: { offer: { enabled: true, text: { en: "Dashain sale", ne: "दशैं छुट" } } } });
    expect(screen.getByText("Dashain sale")).toBeInTheDocument();
  });

  it("shows exactly three reasons to choose the nursery", async () => {
    await renderHome();
    const why = screen.getByRole("region", { name: "Why Plant House Manakamana Nursery" });
    expect(within(why).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([
      "Healthy, nursery-grown plants",
      "Expert care advice",
      "Delivery in Pokhara and nearby",
    ]);
  });

  it("hides testimonials while the list is empty, shows real ones when set", async () => {
    const { unmount } = await renderHome({ settings: { testimonials: [] } });
    expect(screen.queryByRole("region", { name: "What customers say" })).toBeNull();
    unmount();
    await renderHome({ settings: { testimonials: [{ id: "t1", name: "Sita", text: { en: "Lovely roses.", ne: "राम्रा गुलाफ।" } }] } });
    const region = screen.getByRole("region", { name: "What customers say" });
    expect(within(region).getByText("Lovely roses.")).toBeInTheDocument();
    expect(within(region).getByText("Sita")).toBeInTheDocument();
  });

  it("Visit Us shows hours from settings and the address, and loads the map lazily", async () => {
    await renderHome({
      settings: { hours: { en: "Daily 7am–6pm", ne: "दैनिक बिहान ७–साँझ ६" }, address: "Chauthe, Pokhara", mapQuery: "Plant House Manakamana Nursery Chauthe" },
    });
    const visit = screen.getByRole("region", { name: "Visit us" });
    expect(within(visit).getByText("Daily 7am–6pm")).toBeInTheDocument();
    expect(within(visit).getByText("Chauthe, Pokhara")).toBeInTheDocument();
    // Placeholder first: no iframe until the map scrolls near the viewport.
    expect(visit.querySelector("iframe")).toBeNull();
    const map = visit.querySelector("[data-lazy-map]")!;
    expect(map).not.toBeNull();
    const obs = observers.find((o) => o.els.includes(map))!;
    expect(obs).toBeDefined();
    act(() => obs.cb([{ isIntersecting: true, target: map } as unknown as IntersectionObserverEntry], {} as IntersectionObserver));
    const iframe = visit.querySelector("iframe")!;
    expect(iframe.getAttribute("src")).toBe(
      "https://www.google.com/maps?q=Plant%20House%20Manakamana%20Nursery%20Chauthe&output=embed",
    );
    expect(iframe).toHaveAttribute("title");
  });

  it("Visit Us hides a blank hours line and falls back to Pokhara Public School for the map", async () => {
    await renderHome({ settings: { hours: { en: "", ne: "" }, mapQuery: "" } });
    const visit = screen.getByRole("region", { name: "Visit us" });
    expect(within(visit).queryByText("Opening hours")).toBeNull();
    const map = visit.querySelector("[data-lazy-map]")!;
    const obs = observers.find((o) => o.els.includes(map))!;
    act(() => obs.cb([{ isIntersecting: true, target: map } as unknown as IntersectionObserverEntry], {} as IntersectionObserver));
    expect(visit.querySelector("iframe")!.getAttribute("src")).toContain("q=Pokhara%20Public%20School%2C%20Chauthe%2C%20Pokhara");
  });

  it("Visit Us shows phone, WhatsApp, email and hours with WhatsApp / Call / Chat buttons", async () => {
    await renderHome({
      settings: { phone: "9812345678", whatsapp: "9812345678", email: "hello@example.com", hours: { en: "Daily 7am–6pm", ne: "दैनिक" } },
    });
    const visit = screen.getByRole("region", { name: "Visit us" });
    expect(within(visit).getByRole("link", { name: "9812345678" })).toHaveAttribute("href", "tel:9812345678");
    expect(within(visit).getByRole("link", { name: "hello@example.com" })).toHaveAttribute("href", "mailto:hello@example.com");
    expect(within(visit).getByText("Daily 7am–6pm")).toBeInTheDocument();
    expect(within(visit).getByRole("link", { name: "Chat on WhatsApp" })).toHaveAttribute("href", "https://wa.me/9779812345678");
    expect(within(visit).getByRole("link", { name: "Call us" })).toHaveAttribute("href", "tel:9812345678");
    expect(within(visit).getByRole("button", { name: "Chat with us" })).toBeInTheDocument();
  });

  it("Visit Us hides blank contact lines and the WhatsApp / Call buttons, keeps Chat", async () => {
    await renderHome({ settings: { phone: "", whatsapp: "", email: "", hours: { en: "", ne: "" } } });
    const visit = screen.getByRole("region", { name: "Visit us" });
    for (const label of ["Phone", "WhatsApp", "Email", "Opening hours"]) expect(within(visit).queryByText(label)).toBeNull();
    expect(within(visit).queryByRole("link", { name: "Chat on WhatsApp" })).toBeNull();
    expect(within(visit).queryByRole("link", { name: "Call us" })).toBeNull();
    expect(within(visit).getByRole("button", { name: "Chat with us" })).toBeInTheDocument();
    expect(within(visit).getByText("Address")).toBeInTheDocument();
  });

  it("has a home title with the target phrase in both languages", async () => {
    const en = await generateMetadata({ params: Promise.resolve({ lang: "en" }) } as Parameters<typeof generateMetadata>[0]);
    expect(String(en.title)).toContain("Plant Nursery in Pokhara");
    expect(en.description).toMatch(/Chauthe, Pokhara\. Buy plants online in Nepal/);
    const ne = await generateMetadata({ params: Promise.resolve({ lang: "ne" }) } as Parameters<typeof generateMetadata>[0]);
    expect(String(ne.title)).toContain("पोखरा");
  });
});
