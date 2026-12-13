import "server-only";

type Deps = { fetch?: typeof fetch; token?: string; chatId?: string };

export async function sendTelegram(text: string, deps: Deps = {}): Promise<{ ok: boolean }> {
  const token = deps.token ?? process.env.TELEGRAM_BOT_TOKEN;
  const chatId = deps.chatId ?? process.env.TELEGRAM_CHAT_ID;
  // Dev/test only: append the alert text to a file instead of calling Telegram. Inactive unless set.
  // Never honoured in production or on Vercel, where it would swallow real alerts.
  const stubFile = process.env.NODE_ENV !== "production" && !process.env.VERCEL ? process.env.TELEGRAM_STUB_FILE : undefined;
  if (stubFile && !deps.fetch) {
    try {
      const { appendFile, mkdir } = await import("node:fs/promises");
      const { dirname } = await import("node:path");
      await mkdir(dirname(stubFile), { recursive: true });
      await appendFile(stubFile, `--- ${new Date().toISOString()} ---\n${text}\n\n`);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }
  if (!token || !chatId) return { ok: false };
  const doFetch = deps.fetch ?? fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await doFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: ctrl.signal,
    });
    return { ok: res.ok };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
