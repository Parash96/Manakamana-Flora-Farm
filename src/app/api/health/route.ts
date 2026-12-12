import { getStore } from "@/data/store";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    await getStore().getSettings();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
