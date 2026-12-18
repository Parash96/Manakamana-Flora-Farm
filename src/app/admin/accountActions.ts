"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { changeAccount, requestPasswordReset, resetPassword, type Result } from "@/lib/adminAccount";
import { requireAdmin } from "@/lib/adminSession";
import { createSession, SESSION_COOKIE, SESSION_MAX_AGE_S } from "@/lib/auth";
import { clientIp } from "@/lib/clientIp";

async function ip(): Promise<string> {
  return clientIp({ headers: await headers() } as unknown as Request);
}

export const NEUTRAL_FORGOT = "If that account exists, we've emailed a reset link. It works for 30 minutes.";

export async function forgotPassword(
  _prev: { error?: string; message?: string } | undefined,
  form: FormData,
): Promise<{ error?: string; message?: string }> {
  const res = await requestPasswordReset(String(form.get("identifier") ?? ""), await ip());
  return res.ok ? { message: NEUTRAL_FORGOT } : { error: res.error };
}

export async function submitReset(_prev: { error?: string } | undefined, form: FormData): Promise<{ error: string }> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords do not match" };
  const res: Result = await resetPassword(String(form.get("token") ?? ""), password, await ip());
  if (!res.ok) return { error: res.error };
  redirect("/admin/login?reset=1");
}

export async function saveAccount(
  _prev: { error?: string; saved?: boolean } | undefined,
  form: FormData,
): Promise<{ error?: string; saved?: boolean }> {
  await requireAdmin();
  const newPassword = String(form.get("newPassword") ?? "");
  if (newPassword && newPassword !== String(form.get("confirm") ?? "")) return { error: "The two new passwords do not match" };
  const res = await changeAccount(
    {
      currentPassword: String(form.get("currentPassword") ?? ""),
      username: String(form.get("username") ?? ""),
      email: String(form.get("email") ?? ""),
      newPassword,
    },
    await ip(),
  );
  if (!res.ok) return { error: res.error };
  if (res.passwordChanged) {
    // Every other session just died; keep this one signed in.
    (await cookies()).set(SESSION_COOKIE, await createSession(res.sv), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_S,
    });
  }
  return { saved: true };
}
