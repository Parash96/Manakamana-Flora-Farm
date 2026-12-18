import { siteFallback } from "@/config/site";
import { ForgotForm } from "../_components/ForgotForm";

export const dynamic = "force-dynamic";

export default function ForgotPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="text-sm font-medium text-base/70">{siteFallback.name}</p>
        <h1 className="text-4xl font-semibold">Forgot password</h1>
        <p className="mt-2 text-sm text-base/70">Enter your username or email. We will email a link to the address on the account.</p>
      </div>
      <ForgotForm />
    </main>
  );
}
