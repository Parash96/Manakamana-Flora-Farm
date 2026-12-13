import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { CartView } from "@/components/checkout/CartView";

export async function generateMetadata({ params }: PageProps<"/[lang]/cart">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("cart.title", isLang(lang) ? lang : "en"), robots: { index: false } };
}

export default async function CartPage({ params }: PageProps<"/[lang]/cart">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <header className="mb-10 max-w-3xl">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("cart.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("cart.pageLead", lang)}</p>
      </header>
      <CartView lang={lang} />
    </div>
  );
}
