import type { Metadata } from "next";
import Link from "next/link";
import { siteFallback } from "@/config/site";
import { isResetTokenValid } from "@/lib/adminAccount";
import { ResetForm } from "../_components/ResetForm";
import { btnPrimary } from "../_components/ui";

export const dynamic = "force-dynamic";
// The token is in the URL: never leak it through the Referer header.
export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = await isResetTokenValid(token);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="text-sm font-medium text-base/70">{siteFallback.name}</p>
        <h1 className="text-4xl font-semibold">Choose a new password</h1>
      </div>
      {valid ? (
        <ResetForm token={token} />
      ) : (
        <div className="space-y-4">
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">
            This reset link is invalid or has expired.
          </p>
          <Link href="/admin/forgot" className={`${btnPrimary} w-full`}>Ask for a new link</Link>
        </div>
      )}
    </main>
  );
}
