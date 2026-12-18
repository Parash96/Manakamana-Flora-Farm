import { cookieFromHeader, SESSION_COOKIE, verifySession } from "@/lib/auth";
import { IMAGE_WIDTHS, ImageError, MAX_UPLOAD_BYTES, saveImage, type ImageParts } from "@/lib/saveImage";

export const dynamic = "force-dynamic";

const json = (body: unknown, status: number) => Response.json(body, { status });

/**
 * Multipart fields: w480, w960, w1600 (WebP or JPEG) and og (1200x630 JPEG), all made in the
 * browser (admin/_lib/imageUpload.ts), plus slug. The server only checks and stores them.
 */
export async function POST(req: Request): Promise<Response> {
  if (!(await verifySession(cookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE)))) {
    return json({ error: "Unauthorized" }, 401);
  }
  const declared = Number(req.headers.get("content-length"));
  if (declared > MAX_UPLOAD_BYTES + 64 * 1024) return json({ error: "Image is larger than 4 MB" }, 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ error: "Expected a multipart upload" }, 400);
  }
  const slug = String(form.get("slug") ?? "");
  const files = [...IMAGE_WIDTHS.map((w) => `w${w}`), "og"].map((k) => form.get(k));
  if (files.some((f) => !(f instanceof File) || f.size === 0)) return json({ error: "Choose an image" }, 400);
  const total = (files as File[]).reduce((n, f) => n + f.size, 0);
  if (total > MAX_UPLOAD_BYTES) return json({ error: "Image is larger than 4 MB" }, 413);

  const bytes = await Promise.all((files as File[]).map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const parts = { 480: bytes[0], 960: bytes[1], 1600: bytes[2], og: bytes[3] } as ImageParts;
  try {
    return json(await saveImage(parts, slug), 200);
  } catch (e) {
    if (e instanceof ImageError) return json({ error: e.message }, 415);
    return json({ error: "Could not save the image" }, 500);
  }
}
