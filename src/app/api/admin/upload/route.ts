import { cookieFromHeader, readSession, SESSION_COOKIE } from "@/lib/auth";
import { ImageError, MAX_UPLOAD_BYTES, saveImage } from "@/lib/saveImage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status: number) => Response.json(body, { status });

export async function POST(req: Request): Promise<Response> {
  if (!(await readSession(cookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE)))) {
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
  const file = form.get("file");
  const slug = String(form.get("slug") ?? "");
  if (!(file instanceof File) || file.size === 0) return json({ error: "Choose an image" }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return json({ error: "Image is larger than 4 MB" }, 413);

  try {
    const saved = await saveImage(Buffer.from(await file.arrayBuffer()), slug);
    return json(saved, 200);
  } catch (e) {
    if (e instanceof ImageError) return json({ error: e.message }, 415);
    return json({ error: "Could not save the image" }, 500);
  }
}
