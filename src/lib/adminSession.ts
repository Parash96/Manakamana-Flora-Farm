import "server-only";
import { cookies } from "next/headers";
import { readSession, SESSION_COOKIE } from "./auth";

export async function hasAdminSession(): Promise<boolean> {
  const jar = await cookies();
  return (await readSession(jar.get(SESSION_COOKIE)?.value)) !== null;
}

/** Every server action calls this first; never rely on the proxy alone. */
export async function requireAdmin(): Promise<void> {
  if (!(await hasAdminSession())) throw new Error("Unauthorized");
}
