import { getStore } from "@/data/store";
import { OrdersList } from "../../_components/OrdersList";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const orders = await getStore().listOrders();
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Orders</h1>
      <OrdersList orders={orders} />
    </div>
  );
}
