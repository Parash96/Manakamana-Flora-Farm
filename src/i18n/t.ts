import { dict, type DictKey } from "./dict";

export type Lang = "en" | "ne";
export type { DictKey };

type FallbackRecorder = (lang: Lang, key: string) => void;
let recorder: FallbackRecorder | null = null;

/** Test hook: called whenever t() has to fall back from `lang` to English (or to the bare key). */
export function __recordFallbacks(fn: FallbackRecorder | null): void {
  recorder = fn;
}

export function t(
  key: DictKey,
  lang: Lang,
  vars?: Record<string, string | number>,
): string {
  let s = dict[lang][key] as string | undefined;
  if (s === undefined || s === "") {
    recorder?.(lang, key);
    s = dict.en[key] ?? key;
  }
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  }
  return s;
}
