export const MAX_BODY_BYTES = 64 * 1024;

export type BodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: "bad-json" | "too-large" };

/** Size-guarded JSON object reader (413 before parsing; also caps when content-length is absent). */
export async function readJsonBody(req: Request): Promise<BodyResult> {
  const len = Number(req.headers.get("content-length"));
  if (Number.isFinite(len) && len > MAX_BODY_BYTES) return { ok: false, status: 413, error: "too-large" };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, error: "bad-json" };
  }
  if (text.length > MAX_BODY_BYTES) return { ok: false, status: 413, error: "too-large" };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "bad-json" };
  }
}
