import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "@/styles/globals.css";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { buildSearchIndex } from "@/search/index";
import { toCatalog } from "@/shop/catalog";
import { ShopProviders } from "@/components/ShopProviders";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { CartDrawer } from "@/components/CartDrawer";
import { StickyWhatsApp } from "@/components/StickyWhatsApp";
import { SmoothScroll } from "@/motion/Lenis";
import { Cursor } from "@/motion/Cursor";
import { PageTransition } from "@/motion/PageTransition";
import { Preloader, PRELOADER_SCRIPT } from "@/motion/Preloader";

// No `dynamicParams = false` here: it would make every child route 404 on unknown params, so a
// plant added in admin after a build would 404 until a redeploy. Unknown languages hit notFound().
export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "ne" }];
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return {
    title: { default: "Manakamana Flora Farm", template: "%s | Manakamana Flora Farm" },
    description: t("common.heroSub", l),
  };
}

export const viewport: Viewport = {
  themeColor: "#0f1a14",
  colorScheme: "dark",
};

/** Root layout for every public page (/ and /ne/…): shell, providers and the motion layer. */
export default async function PublicLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();

  const store = getStore();
  const [settings, products] = await Promise.all([store.getSettings(), store.listProducts()]);

  return (
    <html lang={lang === "ne" ? "ne" : "en"} className="antialiased" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/fraunces-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        {lang === "ne" ? (
          <link rel="preload" href="/fonts/mukta-devanagari-400.woff2" as="font" type="font/woff2" crossOrigin="" />
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: PRELOADER_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <ShopProviders lang={lang} catalog={toCatalog(products)}>
          <Header lang={lang} searchIndex={buildSearchIndex(products)} />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <Footer lang={lang} settings={settings} />
          <CartDrawer lang={lang} />
          {/* Chat widget mount point (Task 11): <ChatWidget lang={lang} settings={...} /> — listens to chatBus "mff:open-chat". */}
          <StickyWhatsApp whatsapp={settings.whatsapp} lang={lang} />
        </ShopProviders>
        <SmoothScroll />
        <PageTransition />
        <Cursor />
        <Preloader />
      </body>
    </html>
  );
}
