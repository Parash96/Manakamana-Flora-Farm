import { isAdminConfigured } from "@/lib/auth";
import { LoginForm } from "../_components/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div>
        <p className="text-sm font-medium text-base/70">Manakamana Flora Farm</p>
        <h1 className="text-4xl font-semibold">Owner login</h1>
      </div>
      <LoginForm configured={isAdminConfigured()} />
    </main>
  );
}
