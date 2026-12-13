import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import images from "@/data/seed/images.json";
import categoryImages from "@/data/seed/categoryImages.json";
import { CATEGORIES } from "@/data/types";
import { isLang } from "@/i18n/paths";
import { t, type DictKey } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";

export async function generateMetadata({ params }: PageProps<"/[lang]/credits">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/credits", title: t("credits.metaTitle", l), description: t("credits.metaDesc", l) });
}

type Credit = { title?: string; author?: string; license?: string; licenseUrl?: string; source?: string };
const records = images as Record<string, Credit>;
const categoryRecords = categoryImages as Record<string, Credit>;

const FONTS = [
  { key: "credits.fontFraunces", href: "https://fonts.google.com/specimen/Fraunces" },
  { key: "credits.fontInter", href: "https://fonts.google.com/specimen/Inter" },
  { key: "credits.fontMukta", href: "https://fonts.google.com/specimen/Mukta" },
] as const;

const OFL = "https://openfontlicense.org/open-font-license-official-text/";
const safe = (u?: string) => (u && /^https?:\/\//.test(u) ? u : undefined);

/** /credits — author, licence and source for every seed photograph (products and home categories), and the fonts. */
export default async function CreditsPage({ params }: PageProps<"/[lang]/credits">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const products = await getStore().listProducts();
  // One row per credited product photo, then the five home-page category photos.
  const rows = [
    ...products
      .map((p) => ({ key: p.id, name: lang === "ne" ? p.localName || p.name : p.name, credit: records[p.slug] }))
      .filter((r) => Boolean(r.credit?.author)),
    ...CATEGORIES.map((c) => ({
      key: `category-${c}`,
      name: t("credits.categoryPhoto", lang, { name: t(`cat.${c}` as DictKey, lang) }),
      credit: categoryRecords[c],
    })).filter((r) => Boolean(r.credit?.author)),
  ] as { key: string; name: string; credit: Credit }[];
  const th = "px-4 py-3 text-left text-xs font-semibold tracking-[0.12em] text-leaf uppercase tracking-ne-safe";
  const a = "mff-underline relative text-leaf";

  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <header className="mb-12 max-w-3xl">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("credits.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("credits.lead", lang)}</p>
        <p className="mt-3 text-cream/75">{t("credits.adapted", lang)}</p>
      </header>

      <section aria-labelledby="photos-title">
        <h2 id="photos-title" className="mb-5 font-heading text-3xl text-cream">
          {t("credits.photosTitle", lang)}
        </h2>
        <div className="overflow-hidden rounded-[1.25rem] border border-cream/10">
          <table className="block w-full border-collapse text-left md:table">
            <thead className="sr-only bg-[#152219] md:table-header-group">
              <tr>
                <th scope="col" className={th}>{t("credits.plant", lang)}</th>
                <th scope="col" className={th}>{t("credits.author", lang)}</th>
                <th scope="col" className={th}>{t("credits.licence", lang)}</th>
                <th scope="col" className={th}>{t("credits.source", lang)}</th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group">
              {rows.map(({ key, name, credit }) => {
                const licenceUrl = safe(credit.licenseUrl);
                const source = safe(credit.source);
                return (
                  <tr key={key} className="block border-t border-cream/10 px-4 py-3 align-top first:border-t-0 md:table-row md:p-0 md:first:border-t">
                    <th scope="row" className="block pb-1 font-medium text-cream md:table-cell md:px-4 md:py-3 md:pb-3">
                      {name}
                    </th>
                    <td className="block py-0.5 text-cream/80 md:table-cell md:px-4 md:py-3">{credit.author}</td>
                    <td className="block py-0.5 text-cream/80 md:table-cell md:px-4 md:py-3">
                      {licenceUrl ? (
                        <a href={licenceUrl} target="_blank" rel="noopener noreferrer" className={a}>
                          {credit.license}
                        </a>
                      ) : (
                        credit.license
                      )}
                    </td>
                    <td className="block py-0.5 text-cream/80 md:table-cell md:px-4 md:py-3">
                      {source ? (
                        <a href={source} target="_blank" rel="noopener noreferrer" className={a}>
                          {t("credits.viewSource", lang)}
                        </a>
                      ) : null}
                      {credit.title ? (
                        <span className="block text-sm break-words text-cream/60">{credit.title.replace(/^File:/, "")}</span>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="fonts-title" className="mt-16">
        <h2 id="fonts-title" className="mb-3 font-heading text-3xl text-cream">
          {t("credits.fontsTitle", lang)}
        </h2>
        <p className="mb-5 max-w-2xl text-cream/75">
          {t("credits.fontsLead", lang)}{" "}
          <a href={OFL} target="_blank" rel="noopener noreferrer" className={a}>
            SIL OFL 1.1
          </a>
        </p>
        <ul className="flex flex-col gap-2">
          {FONTS.map((f) => (
            <li key={f.key}>
              <a href={f.href} target="_blank" rel="noopener noreferrer" className={`${a} inline-flex min-h-11 items-center text-lg`}>
                {t(f.key, lang)}
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
