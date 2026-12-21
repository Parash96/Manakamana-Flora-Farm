import { getStore } from "@/data/store";
import { manualPayFor } from "@/lib/paymentMode";

export const dynamic = "force-dynamic";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/**
 * The owner's eSewa QR as a same-origin download. The stored image may live on another origin (Supabase
 * storage), where <a download> is ignored, so we serve it ourselves with Content-Disposition: attachment.
 * Only the configured, already-validated own-upload QR is ever fetched (manualPayFor checks isOwnUploadUrl).
 */
export async function GET(req: Request): Promise<Response> {
  try {
    const pay = manualPayFor("eSewa", (await getStore().getSettings()).payments);
    if (!pay?.qrUrl) return new Response("Not found", { status: 404 });
    const upstream = await fetch(new URL(pay.qrUrl, req.url), { signal: AbortSignal.timeout(5000) });
    const type = upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!upstream.ok || !upstream.body || !EXT[type]) return new Response("Not found", { status: 404 });
    return new Response(upstream.body, {
      headers: {
        "content-type": type,
        "content-disposition": `attachment; filename="esewa-qr.${EXT[type]}"`,
        "cache-control": "public, max-age=300",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
