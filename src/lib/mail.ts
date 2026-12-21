import "server-only";

type Deps = { fetch?: typeof fetch; apiKey?: string; from?: string; brevoKey?: string; brevoSender?: { email: string; name?: string } };
export type Mail = { to: string; subject: string; text: string };

/**
 * Sends one plain-text mail. Provider: Brevo (BREVO_API_KEY; POST https://api.brevo.com/v3/smtp/email) when set, else
 * Resend (RESEND_API_KEY; https://resend.com/docs/api-reference/emails/send-email), else the dev log.
 * No key at all: in development the mail (with its link) is appended to .data/mail.log instead;
 * in production it is an error (logged) and nothing is sent. Any non-2xx from Resend is a failure.
 * Never logs the mail body in production.
 */
export async function sendMail(mail: Mail, deps: Deps = {}): Promise<{ ok: boolean }> {
  const brevoKey = deps.brevoKey ?? (deps.apiKey ? undefined : process.env.BREVO_API_KEY);
  const apiKey = deps.apiKey ?? process.env.RESEND_API_KEY;
  const production = process.env.NODE_ENV === "production" || !!process.env.VERCEL;
  if (brevoKey) return sendBrevo(mail, brevoKey, deps);
  if (!apiKey) {
    if (production) {
      console.error("mail: neither BREVO_API_KEY nor RESEND_API_KEY is set; the email was not sent");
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

/** Brevo transactional email: 201 {messageId} on success; any non-2xx is a failure. Never logs the body or token. */
async function sendBrevo(mail: Mail, apiKey: string, deps: Deps): Promise<{ ok: boolean }> {
  const email = deps.brevoSender?.email ?? process.env.BREVO_SENDER_EMAIL;
  if (!email) {
    console.error("mail: BREVO_SENDER_EMAIL is not set; the email was not sent");
    return { ok: false };
  }
  const name = deps.brevoSender?.name ?? process.env.BREVO_SENDER_NAME ?? "Plant House Manakamana Nursery";
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await (deps.fetch ?? fetch)("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { email, name }, to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text }),
      signal: ctrl.signal,
    });
    if (!res.ok) console.error(`mail: Brevo answered ${res.status}`);
    return { ok: res.ok };
  } catch {
    console.error("mail: could not reach Brevo");
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

/** Can a mail actually go out? Always true in development (it is logged); in production a provider key is needed. */
export function mailConfigured(): boolean {
  if (process.env.BREVO_API_KEY || process.env.RESEND_API_KEY) return true;
  return !(process.env.NODE_ENV === "production" || process.env.VERCEL);
}
