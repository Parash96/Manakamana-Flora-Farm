import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { OrderThanks } from "@/components/checkout/OrderThanks";

export async function generateMetadata({ params }: PageProps<"/[lang]/order/[id]">): Promise<Metadata> {
  const { lang } = await params;
  return { title: t("order.title", isLang(lang) ? lang : "en"), robots: { index: false } };
}

export default async function OrderPage({ params }: PageProps<"/[lang]/order/[id]">) {
  const { lang, id } = await params;
  if (!isLang(lang)) notFound();
  let orderId = id;
  try {
    orderId = decodeURIComponent(id);
  } catch {
    /* malformed % escape: keep the raw id; it will not match a server id and shows "can't confirm" */
  }
  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <OrderThanks lang={lang} id={orderId} />
    </div>
  );
}
