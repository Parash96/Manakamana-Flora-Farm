import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MAP_QUERY_FALLBACK, siteFallback } from "@/config/site";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";
import { t } from "@/i18n/t";
import { pageMetadata } from "@/seo/metadata";
import { Reveal } from "@/motion/Reveal";
import { ChatButton } from "@/components/ChatButton";
import { waNumber } from "@/lib/waNumber";
import { LazyMap } from "@/components/home/LazyMap";
import { ClockIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppGlyph } from "@/components/icons";

// Contact details come from admin settings and must be current.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/contact">): Promise<Metadata> {
  const { lang } = await params;
  const l = isLang(lang) ? lang : "en";
  return pageMetadata({ lang: l, path: "/contact", title: t("contact.metaTitle", l), description: t("contact.metaDesc", l) });
}

const link = "inline-flex min-h-11 items-center text-lg text-cream hover:text-leaf";

/** /contact — every line is hidden while blank; the map loads only when it nears the viewport. */
export default async function ContactPage({ params }: PageProps<"/[lang]/contact">) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  const s = await getStore().getSettings();
  const address = s.address.trim() || siteFallback.location;
  const phone = s.phone.trim();
  const wa = s.whatsapp.trim() ? waNumber(s.whatsapp) : "";
  const email = s.email.trim();
  const hours = (s.hours[lang] || s.hours.en).trim();
  const query = s.mapQuery.trim() || MAP_QUERY_FALLBACK;

  const rows = [
    { key: "address", Icon: PinIcon, label: t("footer.address", lang), body: <span className="text-lg text-cream">{address}</span> },
    phone
      ? {
          key: "phone",
          Icon: PhoneIcon,
          label: t("footer.phone", lang),
          body: (
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className={link}>
              {phone}
            </a>
          ),
        }
      : null,
    wa
      ? {
          key: "wa",
          Icon: WhatsAppGlyph,
          label: t("contact.whatsapp", lang),
          body: (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={link}>
              {t("wa.chat", lang)}
            </a>
          ),
        }
      : null,
    email
      ? {
          key: "email",
          Icon: MailIcon,
          label: t("footer.email", lang),
          body: (
            <a href={`mailto:${email}`} className={link}>
              {email}
            </a>
          ),
        }
      : null,
    hours
      ? { key: "hours", Icon: ClockIcon, label: t("footer.hours", lang), body: <span className="text-lg whitespace-pre-line text-cream">{hours}</span> }
      : null,
  ].filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <div className="mx-auto max-w-[90rem] px-5 pt-10 pb-24 md:px-8 md:pt-16">
      <Reveal className="mb-10 max-w-3xl md:mb-14">
        <h1 className="font-heading text-[clamp(2.6rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.015em] text-cream">{t("contact.title", lang)}</h1>
        <p className="mt-4 text-lg text-cream/75">{t("contact.lead", lang)}</p>
      </Reveal>

      <div className="grid gap-10 md:grid-cols-12 md:gap-14">
        <div className="md:col-span-5">
          <dl className="flex flex-col gap-7">
            {rows.map(({ key, Icon, label, body }) => (
              <div key={key} className="relative pl-10">
                <dt className="text-sm text-cream/70">
                  <Icon className="absolute top-0.5 left-0 h-6 w-6 text-leaf" />
                  {label}
                </dt>
                <dd className="mt-1">{body}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-10 rounded-[1.25rem] border border-cream/15 p-6">
            <h2 className="font-heading text-2xl text-cream">{t("contact.chatTitle", lang)}</h2>
            <p className="mt-2 text-cream/75">{t("contact.chatBody", lang)}</p>
            <ChatButton
              label={t("contact.chatCta", lang)}
              className="mt-5 inline-flex min-h-13 items-center rounded-full bg-terracotta px-7 font-semibold text-base transition-colors hover:bg-[#d6825a]"
            />
          </div>
        </div>

        <section aria-labelledby="map-title" className="md:col-span-7">
          <h2 id="map-title" className="sr-only">
            {t("contact.mapHeading", lang)}
          </h2>
          <div className="min-h-[22rem] md:min-h-[32rem]">
            <LazyMap query={query} title={t("home.mapTitle", lang, { place: address })} loadLabel={t("home.mapLoad", lang)} openLabel={t("home.directions", lang)} />
          </div>
        </section>
      </div>
    </div>
  );
}
