import { getStore } from "@/data/store";
import { leadRequestSchema } from "@/data/schemas";
import { leadAlert } from "@/lib/orderMessage";
import { leadMessage, waUrl } from "@/lib/whatsapp";
import { sendTelegram } from "@/lib/telegram";
import { readJsonBody } from "@/lib/readBody";
import { clientIp } from "@/lib/clientIp";
import { allow, looksLikeBot } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

export async function POST(req: Request): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.error }, read.status);
  const body = read.body;

  const now = new Date();
  if (looksLikeBot(body)) return json({ id: null }, 202);

  const parsed = leadRequestSchema.safeParse(body);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0] ?? "body")] ??= issue.message;
    return json({ errors }, 422);
  }
  // Only well-formed attempts count: a 422 must not burn quota.
  if (!(await allow(`leads:${clientIp(req)}`, 10, now))) return json({ error: "too-many" }, 429);
  const d = parsed.data;

  const store = getStore();
  const product = d.productId ? await store.getProductById(d.productId).catch(() => null) : null;
  const lead = await store.createLead(
    {
      name: d.name,
      phone: d.phone,
      ...(product ? { productId: product.id } : {}),
      topic: d.topic,
      question: d.question,
      transcript: d.transcript,
      status: "new",
      telegramSent: false,
      lang: d.lang,
    },
    now,
  );

  const site = process.env.SITE_URL?.replace(/\/$/, "");
  try {
    const { ok } = await sendTelegram(
      leadAlert(
        { name: d.name, phone: d.phone, productName: product?.name, question: d.question },
        site ? `${site}/admin/leads` : undefined,
      ),
    );
    await store.markTelegram("lead", lead.id, ok);
  } catch {
    /* telegramSent stays false */
  }

  let wa: string | null = null;
  try {
    const { whatsapp } = await store.getSettings();
    wa = whatsapp ? waUrl(whatsapp, leadMessage({ name: d.name, productName: product?.name, question: d.question })) : null;
  } catch {
    /* no WhatsApp link */
  }
  return json({ id: lead.id, waUrl: wa }, 201);
}
