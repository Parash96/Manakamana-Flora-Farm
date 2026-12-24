import "server-only";
import { sendOwnerWhatsApp } from "./ownerAlert";
import { sendMail } from "./mail";
import { sendGreenApi } from "./greenApi";

export type OwnerMessage = { subject: string; text: string };
type Deps = {
  settingsEmail?: string;
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  sendMail?: typeof sendMail;
};

/**
 * Tells the owner: WhatsApp (CallMeBot and/or Green-API, each only when configured) and email (OWNER_ALERT_EMAIL, else the settings email)
 * all in parallel, same text. Resolves in every case; one channel failing never affects the other or the caller.
 */
export async function notifyOwner(msg: OwnerMessage, deps: Deps = {}): Promise<void> {
  const env = deps.env ?? process.env;
  const to = (env.OWNER_ALERT_EMAIL?.trim() || deps.settingsEmail?.trim()) ?? "";
  const mail = deps.sendMail ?? sendMail;
  await Promise.allSettled([
    sendOwnerWhatsApp(msg.text, { CALLMEBOT_PHONE: env.CALLMEBOT_PHONE, CALLMEBOT_APIKEY: env.CALLMEBOT_APIKEY }, deps.fetch).catch(() => {}),
    sendGreenApi(
      msg.text,
      {
        GREENAPI_API_URL: env.GREENAPI_API_URL,
        GREENAPI_ID_INSTANCE: env.GREENAPI_ID_INSTANCE,
        GREENAPI_API_TOKEN: env.GREENAPI_API_TOKEN,
        OWNER_WHATSAPP_TO: env.OWNER_WHATSAPP_TO,
      },
      deps.fetch,
    ).catch(() => {}),
    (async () => {
      if (to) await mail({ to, subject: msg.subject, text: msg.text });
    })().catch(() => {}),
  ]);
}
