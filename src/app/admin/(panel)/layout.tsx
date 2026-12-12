import { redirect } from "next/navigation";
import { hasAdminSession } from "@/lib/adminSession";
import { logout } from "../actions";
import { TabBar } from "../_components/TabBar";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await hasAdminSession())) redirect("/admin/login");
  return (
    <>
      <header className="mx-auto flex max-w-3xl items-center justify-between px-4 pt-4">
        <p className="font-heading text-lg font-semibold">Manakamana Flora Farm</p>
        <form action={logout}>
          <button type="submit" className="min-h-11 px-2 text-sm font-medium underline underline-offset-4">Log out</button>
        </form>
      </header>
      <main className="mx-auto max-w-3xl px-4 pt-4 pb-28">{children}</main>
      <TabBar />
    </>
  );
}
