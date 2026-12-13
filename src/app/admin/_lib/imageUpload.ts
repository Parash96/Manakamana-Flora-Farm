/** Browser-side photo prep for the admin upload (Vercel rejects function bodies over ~4.5 MB). */
export const UPLOAD_MAX_SIDE = 2000;
export const UPLOAD_JPEG_QUALITY = 0.85;
/** Files already this small and within the side limit are sent untouched. */
const SKIP_RESIZE_BYTES = 1.5 * 1024 * 1024;
export const TOO_LARGE_MESSAGE = "Photo too large — try a smaller photo";

/** Scale (w, h) so the longest side is at most `max`; never enlarges, never yields a 0 side. */
export function fitWithin(width: number, height: number, max = UPLOAD_MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Message for a failed upload response; `body` is the parsed JSON, or undefined when it was not JSON. */
export function uploadErrorMessage(status: number, body: { error?: string } | undefined): string {
  if (status === 413) return TOO_LARGE_MESSAGE;
  if (status === 401) return "Your session expired — log in again";
  return body?.error ?? "Upload failed";
}

/**
 * Downscales to 2000 px and re-encodes as JPEG 0.85. EXIF orientation is applied by the decoder
 * (imageOrientation "from-image"), so the output has no rotation tag to lose. Any failure falls back
 * to the original file (the server still validates and caps it).
 */
export async function prepareForUpload(file: File): Promise<File> {
  try {
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return file;
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width: srcW, height: srcH } = bitmap;
    const { width, height } = fitWithin(srcW, srcH);
    const resized = width !== srcW || height !== srcH;
    if (!resized && file.size <= SKIP_RESIZE_BYTES) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.fillStyle = "#fff"; // JPEG has no alpha
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", UPLOAD_JPEG_QUALITY));
    if (!blob || (!resized && blob.size >= file.size)) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
