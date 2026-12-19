import { getStore } from "@/data/store";
import { ProductsList } from "../../_components/ProductsList";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ ref?: string; saved?: string }> }) {
  const { ref, saved } = await searchParams;
  const products = await getStore().listProducts();
  return (
    <div className="space-y-4">
      <ProductsList products={products} initialRefOnly={ref === "1"} savedId={saved} />
    </div>
  );
}
