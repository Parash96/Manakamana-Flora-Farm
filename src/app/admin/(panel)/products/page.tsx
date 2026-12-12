import { getStore } from "@/data/store";
import { ProductsList } from "../../_components/ProductsList";

export const dynamic = "force-dynamic";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  const products = await getStore().listProducts();
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold">Products</h1>
      <ProductsList products={products} initialRefOnly={ref === "1"} />
    </div>
  );
}
