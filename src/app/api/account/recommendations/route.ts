import { getStore } from "@/data/store";
import { customerFromRequest } from "@/lib/customerSession";
import { recommendFor } from "@/lib/recommend";
import { toCardProduct } from "@/shop/cardProduct";

export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store", Vary: "Cookie" };

/**
 * "Picked for you" / "Buy again" for the logged-in customer. 204 for logged-out visitors and for no order history;
 * otherwise card fields only (no order ids, quantities, dates or prices paid). Never cacheable: it is one person's list.
 */
export async function GET(req: Request): Promise<Response> {
  try {
    const me = await customerFromRequest(req);
    if (!me) return new Response(null, { status: 204, headers: HEADERS });
    const store = getStore();
    const [orders, products] = await Promise.all([store.listOrdersForCustomer(me.id), store.listProducts()]);
    if (orders.length === 0) return new Response(null, { status: 204, headers: HEADERS });
    const { pickedForYou, buyAgain } = recommendFor(orders, products);
    return Response.json({ pickedForYou: pickedForYou.map(toCardProduct), buyAgain: buyAgain.map(toCardProduct) }, { headers: HEADERS });
  } catch {
    return new Response(null, { status: 204, headers: HEADERS });
  }
}
