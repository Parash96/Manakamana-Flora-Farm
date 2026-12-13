import Link from "next/link";
import { lang as rootLang } from "next/root-params";
import { isLang, localePath } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { LogoMark } from "@/components/Logo";

export default async function NotFound() {
  const raw = await rootLang();
  const lang = raw && isLang(raw) ? raw : "en";
  return (
    <section className="mx-auto flex min-h-[70dvh] max-w-3xl flex-col items-center justify-center gap-6 px-5 py-24 text-center">
      <LogoMark className="h-16 w-16 opacity-90" />
      <p className="font-heading text-7xl text-leaf md:text-8xl">404</p>
      <h1 className="font-heading text-4xl text-cream md:text-5xl">{t("notFound.title", lang)}</h1>
      <p className="max-w-md text-lg text-cream/75">{t("notFound.body", lang)}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href={localePath(lang, "/shop")}
          className="inline-flex min-h-12 items-center rounded-full bg-terracotta px-6 font-semibold text-base transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
        >
          {t("notFound.cta", lang)}
        </Link>
        <Link href={localePath(lang, "/")} className="inline-flex min-h-12 items-center rounded-full border border-cream/25 px-6 text-cream hover:border-leaf hover:text-leaf">
          {t("nav.home", lang)}
        </Link>
      </div>
    </section>
  );
}
