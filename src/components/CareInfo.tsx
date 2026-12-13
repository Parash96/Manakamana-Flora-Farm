import type { Product } from "@/data/types";
import { t, type Lang } from "@/i18n/t";
import { CalendarIcon, DropIcon, RulerIcon, SunIcon } from "./icons";

/** Sunlight / water / season / height, each with an icon. Rows with no text are skipped. */
export function CareInfo({ care, lang }: { care: Product["care"]; lang: Lang }) {
  const rows = [
    { key: "sunlight", Icon: SunIcon, label: t("product.sunlight", lang), value: care.sunlight },
    { key: "water", Icon: DropIcon, label: t("product.water", lang), value: care.water },
    { key: "season", Icon: CalendarIcon, label: t("product.season", lang), value: care.season },
    { key: "height", Icon: RulerIcon, label: t("product.height", lang), value: care.height },
  ].filter((r) => r.value?.trim());
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="care-title">
      <h2 id="care-title" className="mb-4 font-heading text-2xl text-cream">
        {t("product.care", lang)}
      </h2>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {rows.map(({ key, Icon, label, value }) => (
          <div key={key} className="flex items-start gap-3 rounded-2xl border border-cream/12 bg-cream/[0.04] p-4">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-leaf/15 text-leaf">
              <Icon width={20} height={20} />
            </span>
            <div>
              <dt className="text-xs font-medium tracking-wide text-cream/60 uppercase">{label}</dt>
              <dd className="mt-0.5 text-cream">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}
