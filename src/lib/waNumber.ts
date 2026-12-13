import { toWhatsAppNumber } from "./phone";

/** wa.me number: Nepali mobiles get 977; anything else is passed through as digits. */
export function waNumber(raw: string): string {
  return toWhatsAppNumber(raw) ?? raw.replace(/\D/g, "");
}
