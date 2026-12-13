"use client";

import { usePathname } from "next/navigation";
import { stripLang } from "@/i18n/paths";
import { waNumber } from "@/lib/waNumber";
import { t, type Lang } from "@/i18n/t";
import { WhatsAppGlyph } from "./icons";

/** Mobile-only floating WhatsApp button, bottom-left (chat sits bottom-right). Hidden when unset and on /checkout and /contact. */
export function StickyWhatsApp({ whatsapp, lang }: { whatsapp: string; lang: Lang }) {
  const pathname = usePathname() ?? "/";
  const number = whatsapp.trim() ? waNumber(whatsapp) : "";
  if (!number) return null;
  // On the checkout form the floating button would sit over labels and fields; /contact already has the link.
  const page = stripLang(pathname);
  if (page === "/checkout" || page === "/contact") return null;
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
