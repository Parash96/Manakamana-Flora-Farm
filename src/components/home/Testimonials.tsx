import { AccentLast } from "@/components/Accent";
import type { Testimonial } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { Reveal } from "@/motion/Reveal";

/** Real customer words added in admin. Never invented: the section is absent while the list is empty. */
export function Testimonials({ items, lang }: { items: Testimonial[]; lang: Lang }) {
  const list = items.filter((x) => (x.text[lang] || x.text.en).trim());
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="testimonials-title" className="mx-auto max-w-[90rem] px-5 py-24 md:px-8 md:py-32">
      <Reveal stagger>
        <h2 id="testimonials-title" className="display text-display-2 text-cream">
          <AccentLast text={t("home.testimonials", lang)} lang={lang} />
        </h2>
        <ul className="mt-12 grid gap-5 md:mt-16 md:grid-cols-2 xl:grid-cols-3">
          {list.map((x) => (
            <li key={x.id} data-reveal-item>
              <figure className="flex h-full flex-col justify-between gap-8 rounded-[1.25rem] border border-cream/10 bg-[#152219] p-7 md:p-9">
                <blockquote className="display italic text-[1.35rem] leading-snug text-cream md:text-[1.5rem]">
                  <p>
                    <span aria-hidden="true">“</span>
                    <span>{x.text[lang] || x.text.en}</span>
                    <span aria-hidden="true">”</span>
                  </p>
                </blockquote>
                <figcaption className="text-cream/75">{x.name}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
