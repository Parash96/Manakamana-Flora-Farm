import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { getEsewaConfig } from "@/lib/esewa";
import { getKhaltiConfig } from "@/lib/khalti";
import { checkoutModes } from "@/lib/paymentMode";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";

// Contact settings must be current when the order service is down and the page falls back to them.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/checkout">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("checkout.title", isLang(lang) ? lang : "en"), robots: { index: false } };
}

export default async function CheckoutPage({ params }: PageProps<"/[lang]/checkout">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const { whatsapp, phone, payments } = await getStore().getSettings();
  // Booleans only: the keys never leave the server.
  const modes = checkoutModes({ esewa: !!getEsewaConfig(), khalti: !!getKhaltiConfig() }, payments);
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <header className="mb-10 max-w-3xl">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("checkout.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("checkout.lead", lang)}</p>
      </header>
      <CheckoutForm lang={lang} whatsapp={whatsapp} phone={phone} modes={modes} />
    </div>
  );
}
