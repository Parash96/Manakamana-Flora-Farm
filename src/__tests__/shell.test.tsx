import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextRequest } from "next/server";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeProduct } from "./fixtures";
import { defaultSettings } from "@/data/helpers";
import { toCatalog } from "@/shop/catalog";

let pathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { LangToggle } from "@/components/LangToggle";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { StickyWhatsApp } from "@/components/StickyWhatsApp";
import { ShopProviders } from "@/components/ShopProviders";
import { WishlistButton } from "@/components/WishlistButton";
import { localePath, stripLang } from "@/i18n/paths";
import { openChat, onOpenChat } from "@/chat/chatBus";
import { proxy } from "@/proxy";

beforeEach(() => {
  localStorage.clear();
  pathname = "/";
});

function renderHeader(lang: "en" | "ne" = "en") {
  return render(
    <ShopProviders lang={lang} catalog={toCatalog([makeProduct()])}>
      <Header lang={lang} searchIndex={[]} />
      <main id="main">content</main>
    </ShopProviders>,
  );
}

describe("language paths", () => {
  it("toggles /plants/monstera-deliciosa ↔ /ne/plants/monstera-deliciosa", () => {
    pathname = "/plants/monstera-deliciosa";
    const { unmount } = render(<LangToggle lang="en" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/ne/plants/monstera-deliciosa");
    expect(screen.getByRole("link")).toHaveAttribute("hreflang", "ne");
    unmount();
    pathname = "/ne/plants/monstera-deliciosa";
    render(<LangToggle lang="ne" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/plants/monstera-deliciosa");
  });

  it("maps the home page both ways and builds locale paths", () => {
    expect(stripLang("/ne")).toBe("/");
    expect(stripLang("/en/shop")).toBe("/shop");
    expect(stripLang("/nepal")).toBe("/nepal");
    expect(localePath("ne", "/")).toBe("/ne");
    expect(localePath("ne", "/shop?q=x")).toBe("/ne/shop?q=x");
    expect(localePath("en", "/shop")).toBe("/shop");
  });
});

describe("header", () => {
  it("puts the skip link first in tab order, pointing at #main", async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.tab();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute("href", "#main");
  });

  it("shows nav links, categories and the wishlist count", async () => {
    const user = userEvent.setup();
    renderHeader();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Shop" })).toHaveAttribute("href", "/shop");
    expect(within(nav).getByRole("link", { name: "About" })).toHaveAttribute("href", "/about");
    expect(within(nav).getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
    await user.click(within(nav).getByRole("button", { name: "Categories" }));
    expect(within(nav).getByRole("link", { name: "Fruit plants" })).toHaveAttribute("href", "/shop/fruit");
    expect(screen.getByRole("link", { name: /wishlist, 0 saved/i })).toHaveAttribute("href", "/wishlist");
  });

  it("counts wishlist hearts", async () => {
    const user = userEvent.setup();
    render(
      <ShopProviders lang="en" catalog={[]}>
        <Header lang="en" searchIndex={[]} />
        <WishlistButton productId="rose" name="Rose" lang="en" />
      </ShopProviders>,
    );
    await user.click(screen.getByRole("button", { name: "Save Rose to wishlist" }));
    expect(screen.getByRole("link", { name: /wishlist, 1 saved/i })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("mff-wishlist")!)).toEqual({ v: 1, ids: ["rose"] });
  });

  it("opens the mobile menu as a dialog, traps focus and closes on Escape", async () => {
    const user = userEvent.setup();
    renderHeader("ne");
    const toggle = screen.getByRole("button", { name: "मेनु" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    const menu = screen.getByRole("dialog", { name: "मेनु" });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(within(menu).getByRole("link", { name: "पसल" })).toHaveAttribute("href", "/ne/shop");
    // focus stays inside the menu after many tabs
    for (let i = 0; i < 25; i++) await user.tab();
    expect(menu.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "मेनु" })).toBeNull();
    expect(toggle).toHaveFocus();
  });
});

describe("sticky WhatsApp", () => {
  it("renders only when the number is set", () => {
    const { container, rerender } = render(<StickyWhatsApp whatsapp="" lang="en" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<StickyWhatsApp whatsapp="9812345678" lang="en" />);
    expect(screen.getByRole("link", { name: /whatsapp/i })).toHaveAttribute("href", "https://wa.me/9779812345678");
  });

  it("hides on /checkout and /contact (it would cover form fields), in both languages", () => {
    for (const p of ["/checkout", "/ne/checkout", "/contact", "/ne/contact"]) {
      pathname = p;
      const { container, unmount } = render(<StickyWhatsApp whatsapp="9812345678" lang="en" />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
    pathname = "/shop";
    render(<StickyWhatsApp whatsapp="9812345678" lang="en" />);
    expect(screen.getByRole("link", { name: /whatsapp/i })).toBeInTheDocument();
  });
});

describe("footer", () => {
  it("hides blank contact lines and unset socials and shows the copyright", () => {
    const s = defaultSettings();
    const { unmount } = render(<Footer lang="en" settings={s} />);
    expect(screen.queryByText(/@/)).toBeNull();
    expect(screen.queryByRole("link", { name: /facebook|instagram|tiktok/i })).toBeNull();
    expect(screen.getByText("© 2026 Manakamana Flora Farm, Hattigauda, Kathmandu")).toBeInTheDocument();
    unmount();
    render(
      <Footer
        lang="en"
        settings={{ ...s, email: "hello@example.com", phone: "01-4000000", social: { ...s.social, instagram: "https://instagram.com/x" } }}
      />,
    );
    expect(screen.getByRole("link", { name: "hello@example.com" })).toHaveAttribute("href", "mailto:hello@example.com");
    expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/x");
    expect(screen.queryByRole("link", { name: "Facebook" })).toBeNull();
  });
});

describe("chat bus", () => {
  it("dispatches mff:open-chat with the detail and unsubscribes", () => {
    const seen: unknown[] = [];
    const off = onOpenChat((d) => seen.push(d));
    openChat({ productId: "rose" });
    off();
    openChat();
    expect(seen).toEqual([{ productId: "rose" }]);
  });
});

describe("proxy routing", () => {
  const req = (path: string) => new NextRequest(`http://localhost${path}`);
  const rewrite = (res: Response) => {
    const h = res.headers.get("x-middleware-rewrite");
    return h ? new URL(h).pathname + new URL(h).search : null;
  };

  it("rewrites unprefixed public paths to /en", async () => {
    expect(rewrite(await proxy(req("/")))).toBe("/en");
    expect(rewrite(await proxy(req("/shop?q=rose")))).toBe("/en/shop?q=rose");
    expect(rewrite(await proxy(req("/nepal")))).toBe("/en/nepal");
  });

  it("passes /ne, api, assets and files through untouched", async () => {
    for (const p of ["/ne", "/ne/shop", "/api/health", "/uploads/a-1-960.webp", "/img/products/x-960.webp", "/fonts/a.woff2", "/logo.svg", "/_next/static/x.js"]) {
      const res = await proxy(req(p));
      expect(rewrite(res), p).toBeNull();
      expect(res.headers.get("location"), p).toBeNull();
    }
  });

  it("redirects /en/... to the unprefixed path with 308", async () => {
    const a = await proxy(req("/en/shop?q=1"));
    expect(a.status).toBe(308);
    expect(new URL(a.headers.get("location")!).pathname + new URL(a.headers.get("location")!).search).toBe("/shop?q=1");
    const b = await proxy(req("/en"));
    expect(new URL(b.headers.get("location")!).pathname).toBe("/");
  });

  it("serves the generated Open Graph image of /en/plants/<slug> directly (no redirect, no rewrite)", async () => {
    const res = await proxy(req("/en/plants/rose/opengraph-image-1a2b3c"));
    expect(res.headers.get("location")).toBeNull();
    expect(rewrite(res)).toBeNull();
    expect((await proxy(req("/plants/rose/opengraph-image")))?.headers.get("x-middleware-rewrite")).toContain("/en/plants/rose/opengraph-image");
  });
});

describe("public route config", () => {
  // Regression guard: `dynamicParams = false` anywhere in app/[lang] makes every child route
  // 404 on params unknown at build time, so plants added in admin would 404 until a redeploy.
  it("never sets dynamicParams = false under app/[lang]", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(t|j)sx?$/.test(f)) files.push(p);
      }
    };
    walk(path.resolve(__dirname, "../app/[lang]"));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/export\s+const\s+dynamicParams\s*=\s*false/);
  });
});
