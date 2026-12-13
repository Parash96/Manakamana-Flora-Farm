import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

/** Vercel functions reject request bodies over ~4.5 MB; the admin resizes in the browser first. */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const IMAGE_WIDTHS = [480, 960, 1600] as const;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);

export class ImageError extends Error {}

export interface SavedImage {
  /** The 960px variant. */
  url: string;
  srcset: string;
}

export function safeSlug(slug: string): string {
  return slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "image";
}

/** Verifies the bytes really are jpeg/png/webp (by decoding metadata, not by MIME), returns WebP variants. */
export async function renderVariants(input: Buffer): Promise<Map<number, Buffer>> {
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new ImageError("Not a valid image");
  }
  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new ImageError("Use a JPEG, PNG or WebP image");
  const out = new Map<number, Buffer>();
  for (const w of IMAGE_WIDTHS) {
    out.set(w, await sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer());
  }
  return out;
}

type Writer = (name: string, data: Buffer) => Promise<string>;

function localWriter(dir: string): Writer {
  return async (name, data) => {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), data);
    return `/uploads/${name}`;
  };
}

function supabaseWriter(): Writer {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are required when DATA_STORE=supabase");
  const bucket = createClient(url, key, { auth: { persistSession: false } }).storage.from("products");
  return async (name, data) => {
    const { error } = await bucket.upload(name, data, { contentType: "image/webp", upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return bucket.getPublicUrl(name).data.publicUrl;
  };
}

/**
 * Stores 480/960/1600 WebP variants as `<slug>-<ts>-<w>.webp`: public/uploads (local) or the
 * Supabase Storage bucket `products` (DATA_STORE=supabase).
 */
export async function saveImage(
  input: Buffer,
  slug: string,
  opts: { ts?: number; dir?: string; write?: Writer } = {},
): Promise<SavedImage> {
  const variants = await renderVariants(input);
  const write =
    opts.write ??
    (process.env.DATA_STORE === "supabase" ? supabaseWriter() : localWriter(opts.dir ?? path.join(process.cwd(), "public", "uploads")));
  const base = `${safeSlug(slug)}-${opts.ts ?? Date.now()}`;
  const urls = new Map<number, string>();
  for (const [w, data] of variants) urls.set(w, await write(`${base}-${w}.webp`, data));
  return {
    url: urls.get(960)!,
    srcset: IMAGE_WIDTHS.map((w) => `${urls.get(w)} ${w}w`).join(", "),
  };
}
