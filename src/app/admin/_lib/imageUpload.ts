/**
 * Browser-side photo prep for the admin upload. The server (a Cloudflare Worker) cannot resize
 * images, so the browser makes every file the site stores for a photo:
 * 480/960/1600 px wide WebP (JPEG where the browser cannot encode WebP) and a 1200x630 JPEG share card.
 */
export const UPLOAD_MAX_SIDE = 2000;
export const VARIANT_WIDTHS = [480, 960, 1600] as const;
export const OG_SIZE = { width: 1200, height: 630 } as const;
const WEBP_QUALITY = 0.78;
const JPEG_QUALITY = 0.82;
export const TOO_LARGE_MESSAGE = "Photo too large — try a smaller photo";
export const UNREADABLE_MESSAGE = "Could not read this photo — use a JPEG, PNG or WebP";

/** Scale (w, h) so the longest side is at most `max`; never enlarges, never yields a 0 side. */
export function fitWithin(width: number, height: number, max = UPLOAD_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Scale (w, h) to at most `maxWidth` wide; never enlarges, never yields a 0 side. */
export function fitWidth(width: number, height: number, maxWidth: number): { width: number; height: number } {
  const scale = Math.min(1, maxWidth / width);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Source rectangle that covers a target box (centre crop), like CSS object-fit: cover. */
export function coverCrop(srcW: number, srcH: number, dstW: number, dstH: number): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const sw = Math.min(srcW, Math.round(dstW / scale));
  const sh = Math.min(srcH, Math.round(dstH / scale));
  return { sx: Math.round((srcW - sw) / 2), sy: Math.round((srcH - sh) / 2), sw, sh };
}

/** Message for a failed upload response; `body` is the parsed JSON, or undefined when it was not JSON. */
export function uploadErrorMessage(status: number, body: { error?: string } | undefined): string {
  if (status === 413) return TOO_LARGE_MESSAGE;
  if (status === 401) return "Your session expired — log in again";
  return body?.error ?? "Upload failed";
}

export class UnreadableImage extends Error {}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Form fields for /api/admin/upload: w480, w960, w1600 and og. Throws UnreadableImage when the browser cannot decode the file. */
export async function makeUploadParts(file: File): Promise<Record<string, File>> {
  let bitmap: ImageBitmap;
  try {
    // EXIF orientation is applied by the decoder, so the output has no rotation tag to lose.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new UnreadableImage(UNREADABLE_MESSAGE);
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new UnreadableImage(UNREADABLE_MESSAGE);
    const draw = (w: number, h: number, crop?: ReturnType<typeof coverCrop>) => {
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = "#fff"; // JPEG has no alpha
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingQuality = "high";
      if (crop) ctx.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
      else ctx.drawImage(bitmap, 0, 0, w, h);
    };

    const out: Record<string, File> = {};
    // Browsers that cannot encode WebP silently return PNG: then every size is JPEG.
    draw(1, 1);
    const webp = (await encode(canvas, "image/webp", WEBP_QUALITY))?.type === "image/webp";
    const type = webp ? "image/webp" : "image/jpeg";
    for (const max of VARIANT_WIDTHS) {
      const { width, height } = fitWidth(bitmap.width, bitmap.height, max);
      draw(width, height);
      const blob = await encode(canvas, type, webp ? WEBP_QUALITY : JPEG_QUALITY);
      if (!blob) throw new UnreadableImage(UNREADABLE_MESSAGE);
      out[`w${max}`] = new File([blob], `w${max}.${type === "image/webp" ? "webp" : "jpg"}`, { type });
    }
    draw(OG_SIZE.width, OG_SIZE.height, coverCrop(bitmap.width, bitmap.height, OG_SIZE.width, OG_SIZE.height));
    const og = await encode(canvas, "image/jpeg", JPEG_QUALITY);
    if (!og) throw new UnreadableImage(UNREADABLE_MESSAGE);
    out.og = new File([og], "og.jpg", { type: "image/jpeg" });
    return out;
  } finally {
    bitmap.close();
  }
}

