import { dict, type DictKey } from "./dict";

export type Lang = "en" | "ne";
export type { DictKey };

export function t(
  key: DictKey,
  lang: Lang,
  vars?: Record<string, string | number>,
): string {
  let s: string = dict[lang][key] ?? dict.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  }
  return s;
}
