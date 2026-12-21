import { z } from "zod";
import { getStore } from "@/data/store";
import { deliveryPinSchema } from "@/data/schemas";
import { quoteForOrder } from "@/lib/deliveryQuote";
import { readJsonBody } from "@/lib/readBody";
import { clientIp } from "@/lib/clientIp";
import { allow } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

const quoteRequestSchema = deliveryPinSchema.extend({
  items: z
    .array(z.object({ productId: z.string().min(1).max(64), optionKey: z.string().min(1).max(64), qty: z.number().int().min(1).max(99) }))
    .min(1)
    .max(50),
});

/** Live delivery quote for the checkout map. Same function the order uses, so the number matches. */
export async function POST(req: Request): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return json({ error: read.error }, read.status);
  const parsed = quoteRequestSchema.safeParse(read.body);
  if (!parsed.success) return json({ error: "invalid" }, 422);
  const { lat, lng, items } = parsed.data;

  if (!(await allow(`quote:${clientIp(req)}`, 600, new Date()))) return json({ error: "too-many" }, 429);

  const store = getStore();
  const products = (
    await Promise.all([...new Set(items.map((i) => i.productId))].map((id) => store.getProductById(id)))
  ).filter((p): p is NonNullable<typeof p> => !!p);
  const r = await quoteForOrder({ lat, lng }, items, products, await store.getSettings());
  if (!r.ok) return json({ error: r.error }, 422);
  const { fee, vehicle, reason, distanceKm, routed } = r.quote;
  return json({ vehicle, reason, distanceKm, fee, routed }, 200);
}
