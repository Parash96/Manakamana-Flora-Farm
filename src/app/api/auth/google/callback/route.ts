import { NextResponse } from "next/server";
import { finishGoogle } from "@/lib/googleAuth";
import { resetLinkBase } from "@/lib/adminAccount";
import { cookieFromHeader } from "@/lib/auth";
import { ACCOUNT_HINT_COOKIE, CUSTOMER_COOKIE, CUSTOMER_MAX_AGE_S, OAUTH_COOKIE, OAUTH_PATH, createCustomerSession } from "@/lib/customerSession";
import { localePath } from "@/i18n/paths";

export const dynamic = "force-dynamic";

const site = (path: string, req: Request) => new URL(path, resetLinkBase() ?? new URL(req.url).origin);

/** Step 2 of "Continue with Google". Any failure is a redirect to the login page with a generic message, never a 500. */
export async function GET(req: Request): Promise<Response> {
  const sp = new URL(req.url).searchParams;
  const result = await finishGoogle({
    code: sp.get("code"),
    state: sp.get("state"),
    cookie: cookieFromHeader(req.headers.get("cookie"), OAUTH_COOKIE),
  });
  let res: NextResponse;
  if (result.ok) {
    res = NextResponse.redirect(site(result.next, req));
    const opts = { sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: CUSTOMER_MAX_AGE_S };
    res.cookies.set(CUSTOMER_COOKIE, await createCustomerSession(result.customer.id, result.customer.sv), { ...opts, httpOnly: true });
    res.cookies.set(ACCOUNT_HINT_COOKIE, "1", { ...opts, httpOnly: false });
  } else {
    res = NextResponse.redirect(site(`${localePath(result.lang, "/account/login")}?error=google`, req));
  }
  // the state cookie is single use
  res.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_PATH, maxAge: 0 });
  res.headers.set("cache-control", "private, no-store");
  return res;
}
