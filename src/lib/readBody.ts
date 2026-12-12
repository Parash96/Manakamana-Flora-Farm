export const MAX_BODY_BYTES = 64 * 1024;

export type BodyResult =
  | { ok: true; body: Record<string, unknown> }
  | { ok: false; status: 400 | 413; error: "bad-json" | "too-large" };

/** Size-guarded JSON object reader (413 before parsing; streams and counts bytes, cancelling early when content-length is absent). */
export async function readJsonBody(req: Request): Promise<BodyResult> {
  const len = Number(req.headers.get("content-length"));
  if (Number.isFinite(len) && len > MAX_BODY_BYTES) return { ok: false, status: 413, error: "too-large" };
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (req.body) {
    const reader = req.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY_BYTES) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, error: "too-large" };
        }
        chunks.push(value);
      }
    } catch {
      return { ok: false, status: 400, error: "bad-json" };
    }
  }
  const bytes = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    bytes.set(c, off);
    off += c.byteLength;
  }
  const text = new TextDecoder().decode(bytes);
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, error: "bad-json" };
  }
}
