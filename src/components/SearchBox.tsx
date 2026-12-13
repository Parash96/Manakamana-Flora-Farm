"use client";

import { useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { suggest, type SearchIndex } from "@/search/index";
import { t, type Lang } from "@/i18n/t";
import { localePath } from "@/i18n/paths";
import { SearchIcon } from "./icons";

const thumb = (url: string | null) => (url ? url.replace(/-(960|1600)\.webp$/, "-480.webp") : null);

/**
 * Header search: an ARIA combobox with instant suggestions from the small index sent with the
 * page. Enter on a suggestion opens the plant; otherwise the form submits to /shop?q= (works
 * without JavaScript too).
 */
export function SearchBox({
  lang,
  index,
  autoFocus = false,
  onNavigate,
  className = "",
}: {
  lang: Lang;
  index: SearchIndex;
  autoFocus?: boolean;
  onNavigate?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const id = useId();
  const listId = `${id}-list`;
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const results = useMemo(() => suggest(index, q, lang, 6), [index, q, lang]);
  const show = open && q.trim().length > 0;

  const go = (href: string) => {
    setOpen(false);
    setActive(-1);
    onNavigate?.();
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(-1, i - 1));
    } else if (e.key === "Escape" && show) {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Enter" && show && active >= 0 && results[active]) {
      e.preventDefault();
      go(localePath(lang, `/plants/${results[active].slug}`));
    }
  };

  return (
    <form
      role="search"
      action={localePath(lang, "/shop")}
      method="get"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        go(localePath(lang, term ? `/shop?q=${encodeURIComponent(term)}` : "/shop"));
      }}
      className={`relative ${className}`}
    >
      <label htmlFor={`${id}-input`} className="sr-only">
        {t("common.search", lang)}
      </label>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-cream/60" />
      <input
        ref={input}
        id={`${id}-input`}
        name="q"
        type="search"
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${id}-opt-${active}` : undefined}
        autoComplete="off"
        enterKeyHint="search"
        autoFocus={autoFocus}
        placeholder={t("search.placeholder", lang)}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        className="h-11 w-full rounded-full border border-cream/15 bg-cream/[0.06] pr-4 pl-10 text-[0.95rem] text-cream placeholder:text-cream/60 transition-colors duration-200 outline-none hover:border-cream/30 focus:border-leaf focus:bg-cream/[0.09]"
      />
      <div
        id={listId}
        role="listbox"
        aria-label={t("search.suggestions", lang)}
        hidden={!show}
        className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-50 overflow-hidden rounded-2xl border border-cream/10 bg-[#16261c] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.7)]"
      >
        {results.length === 0 ? (
          <p className="px-3 py-3 text-sm text-cream/70">{t("common.noResults", lang)}</p>
        ) : (
          results.map((r, i) => {
            const primary = lang === "ne" ? r.localName : r.name;
            const secondary = lang === "ne" ? r.name : r.localName;
            const src = thumb(r.image);
            return (
              <div
                key={r.slug}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(localePath(lang, `/plants/${r.slug}`));
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 ${i === active ? "bg-cream/10" : ""}`}
              >
                <span className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-cream/10">
                  {src ? <img src={src} alt="" width={40} height={40} loading="lazy" className="h-full w-full object-cover" /> : null}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.95rem] text-cream">{primary}</span>
                  <span className="block truncate text-xs text-cream/65">
                    {secondary} · <i>{r.scientificName}</i>
                  </span>
                </span>
                <span className="hidden shrink-0 text-xs text-leaf sm:block">{t(`cat.${r.category}`, lang)}</span>
              </div>
            );
          })
        )}
        {q.trim() ? (
          <button
            type="submit"
            className="mt-1 flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm text-leaf hover:bg-cream/10"
          >
            {t("search.seeAll", lang, { q: q.trim() })}
          </button>
        ) : null}
      </div>
    </form>
  );
}
