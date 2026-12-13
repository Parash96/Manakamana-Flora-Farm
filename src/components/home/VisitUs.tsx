import { siteFallback } from "@/config/site";
import type { Settings } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { Reveal } from "@/motion/Reveal";
import { ClockIcon, PhoneIcon, PinIcon } from "@/components/icons";
import { LazyMap } from "./LazyMap";

const MAP_FALLBACK = "Hattigauda, Kathmandu";

/** Visit Us: address, hours (hidden while blank), phone when set, and a lazily loaded map. */
export function VisitUs({ settings, lang }: { settings: Settings; lang: Lang }) {
  const address = settings.address.trim() || siteFallback.location;
  const hours = (settings.hours[lang] || settings.hours.en).trim();
  const phone = settings.phone.trim();
  const query = settings.mapQuery.trim() || MAP_FALLBACK;
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

  return (
    <section aria-labelledby="visit-title" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <div className="grid gap-10 md:grid-cols-12 md:gap-14">
        <Reveal className="md:col-span-5">
          <h2 id="visit-title" className="font-heading text-[clamp(2.4rem,5vw,4.25rem)] leading-[1.02] tracking-[-0.015em] text-cream">
            {t("home.visit", lang)}
          </h2>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-cream/80">{t("home.visitLead", lang)}</p>
          <dl className="mt-10 flex flex-col gap-7">
            <div className="relative pl-10">
              <dt className="text-sm text-cream/70">
                <PinIcon className="absolute top-0.5 left-0 h-6 w-6 text-leaf" />
                {t("footer.address", lang)}
              </dt>
              <dd className="mt-1 text-lg text-cream">{address}</dd>
            </div>
            {hours ? (
              <div className="relative pl-10">
                <dt className="text-sm text-cream/70">
                  <ClockIcon className="absolute top-0.5 left-0 h-6 w-6 text-leaf" />
                  {t("footer.hours", lang)}
                </dt>
                <dd className="mt-1 text-lg whitespace-pre-line text-cream">{hours}</dd>
              </div>
            ) : null}
            {phone ? (
              <div className="relative pl-10">
                <dt className="text-sm text-cream/70">
                  <PhoneIcon className="absolute top-0.5 left-0 h-6 w-6 text-leaf" />
                  {t("footer.phone", lang)}
                </dt>
                <dd className="mt-1 text-lg text-cream">
                  <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center hover:text-leaf">
                    {phone}
                  </a>
                </dd>
              </div>
            ) : null}
          </dl>
          <a
            href={directions}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 inline-flex min-h-13 items-center rounded-full border border-cream/30 px-7 text-cream transition-[color,border-color,transform] duration-200 hover:border-leaf hover:text-leaf active:scale-[0.97]"
          >
            {t("home.directions", lang)}
          </a>
        </Reveal>
        <div className="min-h-[22rem] md:col-span-7 md:min-h-[34rem]">
          <LazyMap query={query} title={t("home.mapTitle", lang, { place: address })} loadLabel={t("home.mapLoad", lang)} />
        </div>
      </div>
    </section>
  );
}
