import "server-only";
import { sendOwnerWhatsApp } from "./ownerAlert";
import { sendMail } from "./mail";

export type OwnerMessage = { subject: string; text: string };
type Deps = {
  settingsEmail?: string;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  sendMail?: typeof sendMail;
};

/**
 * Tells the owner: WhatsApp (CallMeBot, only when configured) and email (OWNER_ALERT_EMAIL, else the settings email)
 * in parallel. Resolves in every case; one channel failing never affects the other or the caller.
 */
export async function notifyOwner(msg: OwnerMessage, deps: Deps = {}): Promise<void> {
  const env = deps.env ?? process.env;
  const to = (env.OWNER_ALERT_EMAIL?.trim() || deps.settingsEmail?.trim()) ?? "";
  const mail = deps.sendMail ?? sendMail;
  await Promise.allSettled([
    sendOwnerWhatsApp(msg.text, { CALLMEBOT_PHONE: env.CALLMEBOT_PHONE, CALLMEBOT_APIKEY: env.CALLMEBOT_APIKEY }, deps.fetch).catch(() => {}),
    (async () => {
      if (to) await mail({ to, subject: msg.subject, text: msg.text });
    })().catch(() => {}),
  ]);
}
