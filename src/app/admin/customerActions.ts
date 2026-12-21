"use server";

import { adminSendReset } from "@/lib/customerAccount";
import { requireAdmin } from "@/lib/adminSession";
import { mailConfigured } from "@/lib/mail";

export type SendResetResult = { ok: true } | { ok: false; error: string };

/** Admin: email a password-reset link to a customer. The admin never sees or sets a password. */
export async function sendCustomerReset(customerId: string): Promise<SendResetResult> {
  await requireAdmin();
  if (!mailConfigured()) return { ok: false, error: "Email is not set up (BREVO_API_KEY), so nothing can be sent." };
  const ok = await adminSendReset(String(customerId));
  return ok ? { ok: true } : { ok: false, error: "Could not send the email. Try again later." };
}
