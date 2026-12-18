import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "./auth";

export async function hasAdminSession(): Promise<boolean> {
  const jar = await cookies();
  return (await verifySession(jar.get(SESSION_COOKIE)?.value)) !== null;
}

/** Every server action calls this first; never rely on the proxy alone. */
export async function requireAdmin(): Promise<void> {
  if (!(await hasAdminSession())) throw new Error("Unauthorized");
}
