import "server-only";
import { toWhatsAppNumber } from "./phone";

const TIMEOUT_MS = 10000; // Green-API can take >5 s to answer even when the message goes out
const MAX_CHATS = 3; // the free Green-API Developer plan allows only a few chats

export interface GreenApiEnv {
  GREENAPI_API_URL?: string;
  GREENAPI_ID_INSTANCE?: string;
  GREENAPI_API_TOKEN?: string;
  OWNER_WHATSAPP_TO?: string;
}

/**
 * Recipients as Green-API chat ids (`977XXXXXXXXXX@c.us`). Entries are split on commas, semicolons and newlines only
 * (a number may contain spaces). Mobile numbers only (a landline has no WhatsApp); de-duplicated, at most 3.
 */
export function whatsappChatIds(raw: string | undefined): string[] {
  if (!raw) return [];
  const ids = raw
    .split(/[,;\n]+/)
    .map((x) => toWhatsAppNumber(x.trim()))
    .filter((x): x is string => !!x)
    .map((n) => `${n}@c.us`);
  return [...new Set(ids)].slice(0, MAX_CHATS);
}

/**
 * Best-effort WhatsApp through Green-API (a spare number is the sender). Resolves in every case. The token sits in the
 * URL, so the URL is never logged and the token is masked in any error text. Skipped unless fully and safely configured.
 */
export async function sendGreenApi(text: string, env: GreenApiEnv, doFetch: typeof fetch = fetch): Promise<void> {
  const token = env.GREENAPI_API_TOKEN?.trim();
  const instance = env.GREENAPI_ID_INSTANCE?.trim();
  const rawUrl = env.GREENAPI_API_URL?.trim();
  const chats = whatsappChatIds(env.OWNER_WHATSAPP_TO);
  if (!token || !instance || !rawUrl || chats.length === 0 || !/^\d+$/.test(instance)) return;
  let base: string;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:") return;
    base = rawUrl.replace(/\/+$/, "");
  } catch {
    return;
  }
  const url = `${base}/waInstance${instance}/sendMessage/${encodeURIComponent(token)}`;
  const mask = (s: string) => s.split(token).join("***").split(encodeURIComponent(token)).join("***").slice(0, 200);
  await Promise.allSettled(
    chats.map(async (chatId) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      try {
        const res = await doFetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chatId, message: text }),
          signal: ctrl.signal,
        });
        const body = (await res.json().catch(() => null)) as { idMessage?: unknown } | null;
        if (!res.ok || !body?.idMessage) console.error(`greenApi: answered ${res.status} without a message id`);
      } catch (err) {
        console.error(`greenApi: failed: ${mask(err instanceof Error ? err.message : String(err))}`);
      } finally {
        clearTimeout(timer);
      }
    }),
  );
}
