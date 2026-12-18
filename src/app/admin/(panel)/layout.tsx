import { redirect } from "next/navigation";
import { siteFallback } from "@/config/site";
import { hasAdminSession } from "@/lib/adminSession";
import { AdminShell } from "../_components/AdminShell";
import { getMonthOrders } from "../_lib/recentOrders";
import { unseenCount } from "../_lib/orderView";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await hasAdminSession())) redirect("/admin/login");
  // The badge is a nicety: a failing orders query must not take the whole admin down.
  const unseen = await getMonthOrders().then(unseenCount, () => 0);
  return (
    <AdminShell brand={siteFallback.name} unseen={unseen}>
      {children}
    </AdminShell>
  );
}
