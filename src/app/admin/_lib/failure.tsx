"use client";

import type { ReactNode } from "react";
import { sessionActive } from "../actions";

export function SessionExpired() {
  return (
    <>
      Your session expired —{" "}
      <a href="/admin/login" className="underline">
        log in again
      </a>
    </>
  );
}

/**
 * What to show when a server action threw. An expired session (requireAdmin throws "Unauthorized",
 * but production strips error messages, so we also ask the server) gets a login link;
 * anything else gets `fallback`.
 */
export async function explainFailure(e: unknown, fallback: string): Promise<ReactNode> {
  if (e instanceof Error && e.message === "Unauthorized") return <SessionExpired />;
  try {
    if (!(await sessionActive())) return <SessionExpired />;
  } catch {
    /* offline: the fallback is the honest message */
  }
  return fallback;
}
