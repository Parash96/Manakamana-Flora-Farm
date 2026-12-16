import "server-only";
import { createClient } from "@supabase/supabase-js";
import { imageInfo } from "./imageInfo";

/** Total for all four parts of one upload (the browser makes them; see admin/_lib/imageUpload.ts). */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const IMAGE_WIDTHS = [480, 960, 1600] as const;
/** Social-share card: a JPEG cover crop of the photo, next to the variants as <base>-og.jpg. */
export const OG_SIZE = { width: 1200, height: 630 } as const;

export class ImageError extends Error {}

export interface SavedImage {
  /** The 960px variant. */
  url: string;
  srcset: string;
}

/** The parts of one photo, all made in the browser: three widths (WebP, or JPEG where the browser cannot encode WebP) and the OG crop. */
export type ImageParts = Record<(typeof IMAGE_WIDTHS)[number] | "og", Uint8Array>;

export function safeSlug(slug: string): string {
  return slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "image";
}

/**
 * Checks each part really is what it claims (by its header bytes, not its MIME type): the three
 * widths share one format (WebP or JPEG) and are no wider than their slot; the OG part is a
 * 1200x630 JPEG. Returns the variants' file extension.
 */
export function checkParts(parts: ImageParts): "webp" | "jpg" {
  let format: string | undefined;
  for (const w of IMAGE_WIDTHS) {
    const info = parts[w] && imageInfo(parts[w]);
    if (!info || info.format === "png") throw new ImageError("Use a JPEG, PNG or WebP image");
    if (format && info.format !== format) throw new ImageError("Photo sizes must share one format");
    if (info.width > w) throw new ImageError(`The ${w}px photo is ${info.width}px wide`);
    format = info.format;
  }
  const og = parts.og && imageInfo(parts.og);
  if (!og || og.format !== "jpeg" || og.width !== OG_SIZE.width || og.height !== OG_SIZE.height) {
    throw new ImageError("The share image must be a 1200x630 JPEG");
  }
  return format === "webp" ? "webp" : "jpg";
}

type Writer = (name: string, data: Uint8Array) => Promise<string>;

function localWriter(dir?: string): Writer {
  return async (name, data) => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const path = await import("node:path");
    // Local mode only (DATA_STORE=local); the ignore comment stops Next tracing the whole project.
    const out = dir ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "uploads");
    await mkdir(out, { recursive: true });
    await writeFile(path.join(/*turbopackIgnore: true*/ out, name), data);
    return `/uploads/${name}`;
  };
}

function supabaseWriter(): Writer {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_KEY are required when DATA_STORE=supabase");
  const bucket = createClient(url, key, { auth: { persistSession: false } }).storage.from("products");
  return async (name, data) => {
    const contentType = name.endsWith(".webp") ? "image/webp" : "image/jpeg";
    const { error } = await bucket.upload(name, data, { contentType, upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return bucket.getPublicUrl(name).data.publicUrl;
  };
}

/**
 * Stores `<slug>-<ts>-{480,960,1600}.{webp|jpg}` and `<slug>-<ts>-og.jpg`: in public/uploads
 * (local) or the Supabase Storage bucket `products` (DATA_STORE=supabase).
 */
export async function saveImage(
  parts: ImageParts,
  slug: string,
  opts: { ts?: number; dir?: string; write?: Writer } = {},
): Promise<SavedImage> {
  const ext = checkParts(parts);
  const write = opts.write ?? (process.env.DATA_STORE === "supabase" ? supabaseWriter() : localWriter(opts.dir));
  const base = `${safeSlug(slug)}-${opts.ts ?? Date.now()}`;
  const urls = new Map<number, string>();
  for (const w of IMAGE_WIDTHS) urls.set(w, await write(`${base}-${w}.${ext}`, parts[w]));
  await write(`${base}-og.jpg`, parts.og);
  return {
    url: urls.get(960)!,
    srcset: IMAGE_WIDTHS.map((w) => `${urls.get(w)} ${w}w`).join(", "),
  };
}

