import type { DeliveryQuote, Product, Settings } from "@/data/types";
import { deliveryLoad, fee, roundKm, vehicleFor, type LoadLine } from "@/lib/delivery";
import { withDeliveryDefaults } from "@/lib/deliveryRates";
import { insidePokhara } from "@/lib/pokhara";
import { NURSERY, roadDistanceKm } from "@/lib/roadDistance";

export interface QuoteLine { productId: string; optionKey: string; qty: number }
export type QuoteResult = { ok: true; quote: DeliveryQuote } | { ok: false; error: "invalid" | "outside" };

/**
 * The one place the delivery charge is computed (quote API and order creation both call it).
 * Vehicle comes from the STORED product options, never from client data. The polygon check runs before routing.
 */
export async function quoteForOrder(
  pin: { lat: unknown; lng: unknown } | null | undefined,
  lines: QuoteLine[],
  products: Product[],
  settings: Pick<Settings, "delivery"> | undefined,
): Promise<QuoteResult> {
  const lat = pin?.lat, lng = pin?.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, error: "invalid" };
  }
  if (!insidePokhara(lat, lng)) return { ok: false, error: "outside" };

  const byId = new Map(products.map((p) => [p.id, p]));
  const loads: LoadLine[] = [];
  for (const l of lines) {
    const option = byId.get(l.productId)?.options.find((o) => o.key === l.optionKey);
    if (option) loads.push({ load: deliveryLoad(option, byId.get(l.productId)), qty: l.qty, label: option.label.en });
  }
  const { vehicle, reason } = vehicleFor(loads);
  const road = await roadDistanceKm(NURSERY, { lat, lng });
  const distanceKm = roundKm(road.km);
  return {
    ok: true,
    quote: { fee: fee(vehicle, distanceKm, withDeliveryDefaults(settings?.delivery)), vehicle, reason, distanceKm, lat, lng, routed: road.routed },
  };
}
