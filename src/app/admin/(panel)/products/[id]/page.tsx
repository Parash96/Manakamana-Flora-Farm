import Link from "next/link";
import { notFound } from "next/navigation";
import { getStore } from "@/data/store";
import { PLANT_OPTIONS, type Product } from "@/data/types";
import { ProductForm } from "../../../_components/ProductForm";

export const dynamic = "force-dynamic";

function blankProduct(): Product {
  return {
    id: "", slug: "", name: "", localName: "", scientificName: "", category: "perennials", subcategory: null,
    shortDescription: "", description: "", care: { sunlight: "", water: "", season: "", height: "" },
    images: [], options: PLANT_OPTIONS.map((o) => ({ key: o.key, label: o.label, price: 0, inStock: true })),
    inStock: true, featured: false, plantOfTheMonth: false, sortOrder: 0, priceIsReference: false, createdAt: "", updatedAt: "",
  };
}

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ again?: string }>;
}) {
  const { id } = await params;
  // "Add another product" comes back here with a fresh ?again=: the key gives it a blank form.
  const { again } = await searchParams;
  const product = id === "new" ? blankProduct() : await getStore().getProductById(id);
  if (!product) notFound();
  return (
    <div className="space-y-4">
      <Link
        href={id === "new" ? "/admin/products" : `/admin/products#p-${product.id}`}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-base"
      >
        <span aria-hidden="true">←</span> Back to products
      </Link>
      <h1 className="text-3xl font-semibold">{id === "new" ? "Add product" : product.name}</h1>
      <ProductForm key={again ?? "first"} product={product} isNew={id === "new"} />
    </div>
  );
}
