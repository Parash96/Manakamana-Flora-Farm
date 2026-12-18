import "server-only";

type Deps = { fetch?: typeof fetch; apiKey?: string; from?: string };
export type Mail = { to: string; subject: string; text: string };

/**
 * Sends one plain-text mail through Resend's REST API (https://resend.com/docs/api-reference/emails/send-email).
 * No RESEND_API_KEY: in development the mail (with its link) is appended to .data/mail.log instead;
 * in production it is an error (logged) and nothing is sent. Any non-2xx from Resend is a failure.
 * Never logs the mail body in production.
 */
export async function sendMail(mail: Mail, deps: Deps = {}): Promise<{ ok: boolean }> {
  const apiKey = deps.apiKey ?? process.env.RESEND_API_KEY;
  const production = process.env.NODE_ENV === "production" || !!process.env.VERCEL;
  if (!apiKey) {
    if (production) {
      console.error("mail: RESEND_API_KEY is not set; the email was not sent");
      return { ok: false };
    }
    try {
      const { appendFile, mkdir } = await import("node:fs/promises");
      const path = await import("node:path");
      const dir = process.env.DATA_DIR ?? path.join(process.cwd(), ".data");
      await mkdir(dir, { recursive: true });
      await appendFile(
        path.join(dir, "mail.log"),
        `--- ${new Date().toISOString()} ---\nTo: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n\n`,
      );
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }
  const from = deps.from ?? (process.env.RESEND_FROM || "onboarding@resend.dev");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await (deps.fetch ?? fetch)("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: ctrl.signal,
    });
    if (!res.ok) console.error(`mail: Resend answered ${res.status}`);
    return { ok: res.ok };
  } catch {
    console.error("mail: could not reach Resend");
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}
