import type { Lang } from "@/i18n/t";

/**
 * English headings only: the last word is set in the italic accent. The space stays outside the <em>,
 * so the heading's text content is identical to the dictionary string. Nepali is returned untouched
 * (Devanagari has no italic).
 */
export function AccentLast({ text, lang }: { text: string; lang: Lang }) {
  if (lang === "ne") return <>{text}</>;
  const i = text.lastIndexOf(" ");
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i + 1)}
      <em className="accent">{text.slice(i + 1)}</em>
    </>
  );
}
