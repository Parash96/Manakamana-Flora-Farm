import type { Lang } from "./t";

export const LANGS: readonly Lang[] = ["en", "ne"] as const;

export function isLang(x: string): x is Lang {
  return x === "en" || x === "ne";
}

/** Removes a leading /en or /ne segment: "/ne/shop" -> "/shop", "/ne" -> "/". */
export function stripLang(pathname: string): string {
  const m = /^\/(en|ne)(?=\/|$|\?|#)/.exec(pathname);
  if (!m) return pathname || "/";
  const rest = pathname.slice(m[0].length);
  return rest === "" || rest.startsWith("?") || rest.startsWith("#") ? `/${rest}` : rest;
}

/** Public URL of a path in a language. English has no prefix; Nepali lives under /ne. */
export function localePath(lang: Lang, path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (lang === "en") return p;
  if (p === "/") return "/ne";
  if (p.startsWith("/?") || p.startsWith("/#")) return `/ne${p.slice(1)}`;
  return `/ne${p}`;
}

/** The same page in the other language. */
export function switchLangPath(pathname: string, to: Lang): string {
  return localePath(to, stripLang(pathname));
}
