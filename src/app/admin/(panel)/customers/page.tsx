import { getStore } from "@/data/store";
import { CustomersList, type CustomerRow } from "../../_components/CustomersList";

export const dynamic = "force-dynamic";

/** Customer accounts: email, name, phone, verified, orders count, created. Order counts come from ONE orders query grouped in memory. */
export default async function CustomersPage() {
  const store = getStore();
  let rows: CustomerRow[] = [];
  let problem = "";
  try {
    const [customers, orders] = await Promise.all([store.listCustomers(), store.listOrders()]);
    const counts = new Map<string, number>();
    for (const o of orders) if (o.customerId) counts.set(o.customerId, (counts.get(o.customerId) ?? 0) + 1);
    rows = customers.map((c) => ({
      id: c.id,
      email: c.email,
      name: c.name,
      phone: c.phone,
      verified: c.verified,
      google: !!c.googleSub,
      orders: counts.get(c.id) ?? 0,
      createdAt: c.createdAt,
    }));
  } catch {
    problem = "Customer accounts are not set up yet: run Supabase migration 0003_customers.sql.";
  }
  return (
    <div className="space-y-4">
      <h1 className="font-heading text-2xl font-semibold">Customers</h1>
      {problem ? <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-800">{problem}</p> : <CustomersList customers={rows} />}
    </div>
  );
}
