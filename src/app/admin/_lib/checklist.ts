import type { Settings } from "@/data/types";

export interface ChecklistItem {
  key: string;
  label: string;
  href: string;
}

export function launchChecklist(args: {
  settings: Settings;
  telegramConfigured: boolean;
  referenceCount: number;
  /** Supply sizes (any option of a supplies product) with no delivery load tag. */
  untaggedSupplyCount?: number;
}): ChecklistItem[] {
  const { settings: s, telegramConfigured, referenceCount, untaggedSupplyCount = 0 } = args;
  const blank = (v: string) => !v.trim();
  const items: ChecklistItem[] = [];
  const setting = (key: string, label: string, empty: boolean) =>
    empty && items.push({ key, label, href: "/admin/settings" });
  setting("whatsapp", "WhatsApp number", blank(s.whatsapp));
  setting("phone", "Phone number", blank(s.phone));
  setting("email", "Email", blank(s.email));
  setting("address", "Address", blank(s.address));
  setting("map", "Map location", blank(s.mapQuery));
  setting("hours", "Hours", blank(s.hours.en) && blank(s.hours.ne));
  if (!telegramConfigured) {
    items.push({ key: "telegram", label: "Telegram alerts not configured (set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID)", href: "/admin/settings" });
  }
  if (referenceCount > 0) {
    items.push({
      key: "prices",
      label: `${referenceCount} reference price${referenceCount === 1 ? "" : "s"} left to confirm`,
      href: "/admin/products?ref=1",
    });
  }
  if (untaggedSupplyCount > 0) {
    items.push({
      key: "delivery-tags",
      label: `${untaggedSupplyCount} supply size${untaggedSupplyCount === 1 ? " has" : "s have"} no delivery tag`,
      href: "/admin/products",
    });
  }
  return items;
}
