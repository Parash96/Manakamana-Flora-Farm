import { toWhatsAppNumber } from "@/lib/phone";
import { t, type Lang } from "@/i18n/t";
import { WhatsAppGlyph } from "./icons";

/** wa.me number: Nepali mobiles get 977; anything else is passed through as digits. */
export function waNumber(raw: string): string {
  return toWhatsAppNumber(raw) ?? raw.replace(/\D/g, "");
}

/** Mobile-only floating WhatsApp button, bottom-left (chat sits bottom-right). Hidden when unset. */
export function StickyWhatsApp({ whatsapp, lang }: { whatsapp: string; lang: Lang }) {
  const number = whatsapp.trim() ? waNumber(whatsapp) : "";
  if (!number) return null;
  return (
    <a
      href={`https://wa.me/${number}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t("wa.chat", lang)}
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-30 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_12px_30px_-8px_rgba(0,0,0,0.6)] transition-transform duration-200 active:scale-95 md:hidden"
    >
      <WhatsAppGlyph width={28} height={28} />
    </a>
  );
}
