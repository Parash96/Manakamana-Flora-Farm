import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/lib/auth";

/** First path segments that are never language-routed. */
const PASSTHROUGH = ["ne", "api", "_next", "uploads", "img", "fonts"];

const under = (pathname: string, seg: string) => pathname === `/${seg}` || pathname.startsWith(`/${seg}/`);

/**
 * 1. Admin gate (optimistic only: server actions and the upload route re-check the session).
 * 2. Language routing: public pages live in app/[lang]. English has no URL prefix, so
 *    "/shop" is rewritten to "/en/shop"; a direct "/en/..." is redirected (308) to the
 *    unprefixed URL. "/ne/..." and assets pass through untouched.
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (under(pathname, "admin")) {
    if (pathname !== "/admin/login") {
      const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);
      if (!session) return NextResponse.redirect(new URL("/admin/login", req.url));
    }
    return NextResponse.next();
  }

  if (under(pathname, "en")) {
    // Generated Open Graph images are served as emitted (/en/plants/<slug>/opengraph-image): scrapers
    // should not have to follow a redirect to fetch them.
    if (/\/opengraph-image[^/]*$/.test(pathname)) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }

  // Files (anything with an extension in the last segment) and reserved prefixes.
  if (PASSTHROUGH.some((seg) => under(pathname, seg)) || /\/[^/]*\.[^/]+$/.test(pathname)) {
    return NextResponse.next();
  }

  const url = req.nextUrl.clone();
  url.pathname = pathname === "/" ? "/en" : `/en${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Everything except Next internals and static asset folders; the function filters the rest.
  matcher: ["/((?!_next/static|_next/image|img/|uploads/|fonts/|favicon.ico|icon.svg).*)"],
};
