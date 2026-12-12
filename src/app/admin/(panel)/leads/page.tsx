import { getStore } from "@/data/store";
import { LeadsList } from "../../_components/LeadsList";

export const dynamic = "force-dynamic";

export default async function LeadsPage() {
  const leads = await getStore().listLeads();
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Leads</h1>
      <LeadsList leads={leads} />
    </div>
  );
}
