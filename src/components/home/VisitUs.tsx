import { AccentLast } from "@/components/Accent";
import { MAP_QUERY_FALLBACK, siteFallback } from "@/config/site";
import type { Settings } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { waNumber } from "@/lib/waNumber";
import { Reveal } from "@/motion/Reveal";
import { ChatButton } from "@/components/ChatButton";
import { ClockIcon, MailIcon, PhoneIcon, PinIcon, WhatsAppGlyph } from "@/components/icons";
import { LazyMap } from "./LazyMap";
import { mapSearchUrl } from "./mapUrls";

const link = "inline-flex min-h-11 items-center text-lg text-cream transition-colors hover:text-leaf";
const btn =
  "inline-flex min-h-13 items-center justify-center gap-2 rounded-full px-6 text-[1.02rem] font-semibold transition-[transform,background-color,border-color,color] duration-200 active:scale-[0.97]";

/**
 * Visit Us — the last section of the home page: address, phone, WhatsApp, email and hours from
 * settings (each line hidden while blank), the WhatsApp / Call / Chat buttons (WhatsApp and Call
 * only when their number is set), directions, and the lazily loaded map.
 */
export function VisitUs({ settings, lang }: { settings: Settings; lang: Lang }) {
  const address = settings.address.trim() || siteFallback.location;
  const hours = (settings.hours[lang] || settings.hours.en).trim();
  const phone = settings.phone.trim();
  const tel = phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "";
  const wa = settings.whatsapp.trim() ? waNumber(settings.whatsapp) : "";
  const email = settings.email.trim();
  const query = settings.mapQuery.trim() || MAP_QUERY_FALLBACK;
  const directions = mapSearchUrl(query);

  const rows = [
    { key: "address", Icon: PinIcon, label: t("footer.address", lang), body: <span className="text-lg text-cream">{address}</span> },
    phone
      ? { key: "phone", Icon: PhoneIcon, label: t("footer.phone", lang), body: <a href={tel} className={link}>{phone}</a> }
      : null,
    wa
      ? {
          key: "wa",
          Icon: WhatsAppGlyph,
          label: t("contact.whatsapp", lang),
          body: (
            <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={link}>
              +{wa}
            </a>
          ),
        }
      : null,
    email
      ? { key: "email", Icon: MailIcon, label: t("footer.email", lang), body: <a href={`mailto:${email}`} className={`${link} break-all`}>{email}</a> }
      : null,
    hours
      ? { key: "hours", Icon: ClockIcon, label: t("footer.hours", lang), body: <span className="text-lg whitespace-pre-line text-cream">{hours}</span> }
      : null,
  ].filter((r): r is NonNullable<typeof r> => r !== null);

  return (
    <section aria-labelledby="visit-title" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <div className="grid gap-10 md:grid-cols-12 md:gap-14">
        <Reveal className="md:col-span-5">
          <h2 id="visit-title" className="display text-display-2 text-cream">
            <AccentLast text={t("home.visit", lang)} lang={lang} />
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-cream/80">{t("home.visitLead", lang)}</p>
          <dl className="mt-10 flex flex-col gap-6">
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
          <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {wa ? (
              <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={`${btn} bg-[#25D366] text-[#0b1a10] hover:bg-[#3ee07c]`}>
                <WhatsAppGlyph width={20} height={20} />
                {t("wa.chat", lang)}
              </a>
            ) : null}
            {tel ? (
              <a href={tel} className={`${btn} bg-terracotta text-base hover:bg-[#d6825a]`}>
                <PhoneIcon className="h-5 w-5" />
                {t("home.callUs", lang)}
              </a>
            ) : null}
            <ChatButton label={t("contact.chatCta", lang)} className={`${btn} border border-cream/30 text-cream hover:border-leaf hover:text-leaf`} />
          </div>
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-6 inline-flex min-h-12 items-center gap-2 text-cream transition-colors hover:text-leaf"
          >
            <span className="mff-underline relative py-3">{t("home.directions", lang)}</span>
          </a>
        </Reveal>
        <div className="min-h-[22rem] md:col-span-7 md:min-h-[34rem]">
          <LazyMap query={query} title={t("home.mapTitle", lang, { place: address })} loadLabel={t("home.mapLoad", lang)} openLabel={t("home.directions", lang)} />
        </div>
      </div>
    </section>
  );
}
