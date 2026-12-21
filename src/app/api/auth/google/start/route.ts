import { NextResponse } from "next/server";
import { startGoogle } from "@/lib/googleAuth";
import { resetLinkBase } from "@/lib/adminAccount";
import { OAUTH_COOKIE, OAUTH_MAX_AGE_S, OAUTH_PATH } from "@/lib/customerSession";
import { localePath } from "@/i18n/paths";
import type { Lang } from "@/i18n/t";

export const dynamic = "force-dynamic";

/** Absolute URL on the configured site (never the request host: Host headers can be forged). */
const site = (path: string, req: Request) => new URL(path, resetLinkBase() ?? new URL(req.url).origin);

/** Step 1 of "Continue with Google": sets the signed state cookie and sends the browser to Google. */
export async function GET(req: Request): Promise<Response> {
  const sp = new URL(req.url).searchParams;
  const lang: Lang = sp.get("lang") === "ne" ? "ne" : "en";
  let started: Awaited<ReturnType<typeof startGoogle>> = null;
  try {
    started = await startGoogle({ next: sp.get("next") ?? undefined, lang });
  } catch {
    started = null;
  }
  if (!started) {
    const res = NextResponse.redirect(site(`${localePath(lang, "/account/login")}?error=google`, req));
    res.headers.set("cache-control", "private, no-store");
    return res;
  }
  const res = NextResponse.redirect(started.url);
  res.cookies.set(OAUTH_COOKIE, started.cookie, {
    httpOnly: true,
    sameSite: "lax", // the callback is a top-level GET, so a Lax cookie arrives
    secure: process.env.NODE_ENV === "production",
    path: OAUTH_PATH,
    maxAge: OAUTH_MAX_AGE_S,
  });
  res.headers.set("cache-control", "private, no-store");
  return res;
}
