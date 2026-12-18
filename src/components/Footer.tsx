import Link from "next/link";
import { CATEGORIES, type Settings } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { Logo } from "./Logo";
import { waNumber } from "@/lib/waNumber";
import { ClockIcon, FacebookGlyph, InstagramGlyph, MailIcon, PhoneIcon, PinIcon, TikTokGlyph, WhatsAppGlyph } from "./icons";

const head = "mb-4 text-xs font-semibold tracking-[0.2em] text-leaf uppercase tracking-ne-safe";
const link = "mff-underline relative inline-flex min-h-11 items-center text-cream/80 transition-colors duration-200 hover:text-cream";

/** Site footer. Contact lines, hours and social icons appear only when set in admin. */
export function Footer({ lang, settings }: { lang: Lang; settings: Settings }) {
  const s = settings;
  const hours = s.hours[lang]?.trim() || s.hours.en?.trim();
  const socials = [
    { key: "facebook", label: "Facebook", href: s.social.facebook, Icon: FacebookGlyph },
    { key: "instagram", label: "Instagram", href: s.social.instagram, Icon: InstagramGlyph },
    { key: "tiktok", label: "TikTok", href: s.social.tiktok, Icon: TikTokGlyph },
  ].filter((x) => x.href?.trim());
  const wa = s.whatsapp.trim() ? waNumber(s.whatsapp) : "";

  return (
    <footer className="mt-24 border-t border-cream/10 bg-[#0b140f]">
      <div className="mx-auto grid max-w-[90rem] gap-12 px-5 py-16 md:grid-cols-2 md:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div className="flex flex-col gap-5">
          <Link href={localePath(lang, "/")} aria-label="Plant House Manakamana Nursery" className="self-start">
            <Logo lang={lang} size="lg" />
          </Link>
          <p className="max-w-xs text-cream/75">{t("footer.tagline", lang)}</p>
          {socials.length > 0 ? (
            <div>
              <p className="sr-only">{t("footer.follow", lang)}</p>
              <ul className="flex gap-2">
                {socials.map(({ key, label, href, Icon }) => (
                  <li key={key}>
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={label}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-cream/15 text-cream transition-colors duration-200 hover:border-leaf hover:text-leaf"
                    >
                      <Icon />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <nav aria-label={t("footer.quickLinks", lang)}>
          <p className={head}>{t("footer.quickLinks", lang)}</p>
          <ul>
            {(
              [
                ["nav.shop", "/shop"],
                ["nav.about", "/about"],
                ["nav.contact", "/contact"],
                ["nav.wishlist", "/wishlist"],
                ["nav.cart", "/cart"],
              ] as const
            ).map(([k, href]) => (
              <li key={href}>
                <Link href={localePath(lang, href)} className={link}>
                  {t(k, lang)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t("nav.categories", lang)}>
          <p className={head}>{t("nav.categories", lang)}</p>
          <ul>
            {CATEGORIES.map((c) => (
              <li key={c}>
                <Link href={localePath(lang, `/shop/${c}`)} className={link}>
                  {t(`cat.${c}`, lang)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className={head}>{t("nav.contact", lang)}</p>
          <ul className="flex flex-col gap-1 text-cream/80">
            {s.address.trim() ? (
              <li className="flex min-h-11 items-center gap-3">
                <PinIcon className="shrink-0 text-leaf" />
                <span>
                  <span className="sr-only">{t("footer.address", lang)}: </span>
                  {s.address}
                </span>
              </li>
            ) : null}
            {s.phone.trim() ? (
              <li className="flex items-center gap-3">
                <PhoneIcon className="shrink-0 text-leaf" />
                <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className={link}>
                  {s.phone}
                </a>
              </li>
            ) : null}
            {wa ? (
              <li className="flex items-center gap-3">
                <WhatsAppGlyph className="shrink-0 text-leaf" />
                <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" className={link}>
                  WhatsApp
                </a>
              </li>
            ) : null}
            {s.email.trim() ? (
              <li className="flex items-center gap-3">
                <MailIcon className="shrink-0 text-leaf" />
                <a href={`mailto:${s.email}`} className={link}>
                  {s.email}
                </a>
              </li>
            ) : null}
            {hours ? (
              <li className="flex items-start gap-3 pt-2">
                <ClockIcon className="mt-0.5 shrink-0 text-leaf" />
                <span>
                  <span className="block text-sm text-cream/60">{t("footer.hours", lang)}</span>
                  <span className="whitespace-pre-line">{hours}</span>
                </span>
              </li>
            ) : null}
          </ul>
        </div>
      </div>
      <div className="border-t border-cream/10">
        <div className="mx-auto flex max-w-[90rem] flex-col gap-1 px-5 py-4 pb-24 text-sm text-cream/65 md:flex-row md:items-center md:justify-between md:px-8 md:pb-4">
          <p>{t("footer.copyright", lang)}</p>
          <Link href={localePath(lang, "/credits")} className="mff-underline relative inline-flex min-h-11 items-center self-start text-cream/75 hover:text-cream">
            {t("footer.credits", lang)}
          </Link>
        </div>
      </div>
    </footer>
  );
}
