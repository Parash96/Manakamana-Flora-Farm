import "server-only";
import { getStore } from "@/data/store";
import type { AdminCredentials } from "@/data/types";

export const DEFAULT_ADMIN_USERNAME = "admin";

export type EffectiveCreds = { creds: AdminCredentials; source: "store" | "env" };

/** Usernames and emails compare case-insensitively, ignoring surrounding spaces. */
export const normalizeId = (s: string) => s.trim().toLowerCase();

/**
 * Precedence: once the store holds an admin record, the ADMIN_* env vars are ignored entirely (so a
 * reset or password change truly revokes the env password). With no record the env vars are the
 * bootstrap: ADMIN_USERNAME (default "admin"), ADMIN_PASSWORD_HASH, ADMIN_EMAIL.
 * A store error propagates: the caller must fail closed, never fall back to env.
 */
export async function loadEffectiveCreds(): Promise<EffectiveCreds | null> {
  const stored = await getStore().getAdminCredentials();
  if (stored) return { creds: stored, source: "store" };
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  if (!passwordHash) return null;
  return {
    source: "env",
    creds: {
      username: process.env.ADMIN_USERNAME?.trim() || DEFAULT_ADMIN_USERNAME,
      email: process.env.ADMIN_EMAIL?.trim() ?? "",
      passwordHash,
      sv: 0,
    },
  };
}
