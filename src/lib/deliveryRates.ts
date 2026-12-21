import type { DeliveryRates } from "@/data/types";

/** Starting rates (captain-approved): bike Rs 50 + Rs 25/km, car Rs 150 + Rs 60/km. Editable in admin. */
export const DEFAULT_DELIVERY_RATES: DeliveryRates = {
  bike: { base: 50, perKm: 25 },
  car: { base: 150, perKm: 60 },
};

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : d);

/** Deep-fills stored rates: getSettings only merges top-level keys, so a partial block must not lose defaults. */
export function withDeliveryDefaults(r: Partial<{ bike: Partial<DeliveryRates["bike"]>; car: Partial<DeliveryRates["car"]> }> | undefined): DeliveryRates {
  const d = DEFAULT_DELIVERY_RATES;
  return {
    bike: { base: num(r?.bike?.base, d.bike.base), perKm: num(r?.bike?.perKm, d.bike.perKm) },
    car: { base: num(r?.car?.base, d.car.base), perKm: num(r?.car?.perKm, d.car.perKm) },
  };
}
