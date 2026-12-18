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
import { ChatWidget } from "@/chat/ChatWidget";
import { CartDrawer } from "@/components/CartDrawer";
import { CartBar } from "@/components/CartBar";
import { StickyWhatsApp } from "@/components/StickyWhatsApp";
import { SmoothScroll } from "@/motion/Lenis";
import { Cursor } from "@/motion/Cursor";
import { Ambient } from "@/motion/Ambient";
import { PageTransition } from "@/motion/PageTransition";
import { Preloader, PRELOADER_SCRIPT } from "@/motion/Preloader";
import { JsonLd } from "@/seo/JsonLdScript";
import { storeJsonLd } from "@/seo/jsonld";
import { siteUrl } from "@/seo/metadata";

// No `dynamicParams = false` here: it would make every child route 404 on unknown params, so a
// plant added in admin after a build would 404 until a redeploy. Unknown languages hit notFound().
export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "ne" }];
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: "Plant House Manakamana Nursery", template: "%s | Plant House Manakamana Nursery" },
    description: t("seo.homeDesc", l),
    icons: { icon: "/icon.svg" },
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

  // One instance each, so the RSC payload carries them once (shared with the header search and chat).
  const catalog = toCatalog(products);
  const searchIndex = buildSearchIndex(products);
  const chatSettings = {
    whatsapp: settings.whatsapp,
    phone: settings.phone,
    email: settings.email,
    hours: settings.hours,
    address: settings.address,
    mapQuery: settings.mapQuery,
    faq: settings.faq,
  };

  return (
    <html lang={lang === "ne" ? "ne" : "en"} className="antialiased" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/fraunces-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        {lang === "ne" ? (
          <link rel="preload" href="/fonts/mukta-devanagari-400.woff2" as="font" type="font/woff2" crossOrigin="" />
        ) : null}
        <script dangerouslySetInnerHTML={{ __html: PRELOADER_SCRIPT }} />
        <JsonLd data={storeJsonLd(settings, lang)} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <Ambient />
        <ShopProviders lang={lang} catalog={catalog}>
          <Header lang={lang} searchIndex={searchIndex} />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <Footer lang={lang} settings={settings} />
          <CartDrawer lang={lang} />
          <CartBar lang={lang} />
          <ChatWidget lang={lang} settings={chatSettings} catalog={catalog} searchIndex={searchIndex} />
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
