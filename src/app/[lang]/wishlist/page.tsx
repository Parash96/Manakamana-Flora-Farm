import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { WishlistView } from "@/components/WishlistView";

export async function generateMetadata({ params }: PageProps<"/[lang]/wishlist">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("wishlist.title", isLang(lang) ? lang : "en"), robots: { index: false } };
}

export default async function WishlistPage({ params }: PageProps<"/[lang]/wishlist">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <header className="mb-10 max-w-3xl">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("wishlist.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("wishlist.lead", lang)}</p>
      </header>
      <WishlistView lang={lang} />
    </div>
  );
}
