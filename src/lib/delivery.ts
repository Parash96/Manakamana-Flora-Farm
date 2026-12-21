import type { DeliveryLoad, DeliveryRates, ProductOption, Vehicle } from "@/data/types";
import { withDeliveryDefaults } from "@/lib/deliveryRates";

/** Plant sizes: what each fixed option counts as when the owner has not tagged it. */
const PLANT_DEFAULTS: Record<string, DeliveryLoad> = {
  "pot-big": "heavy",
  "pot-small": "pot",
  "bag-small": "small",
  "bag-big-7in": "small",
};

export const MAX_POTS_BIKE = 4;
export const MAX_SMALL_BIKE = 10;

/**
 * The load tag for an option. An owner tag wins; else plant fixed keys use the spec defaults; any other
 * untagged option counts as "small" so an untagged 25 kg bag at least adds to the limit.
 */
export function deliveryLoad(option: Pick<ProductOption, "key" | "load">, _product?: unknown): DeliveryLoad {
  return option.load ?? PLANT_DEFAULTS[option.key] ?? "small";
}

export interface LoadLine {
  load: DeliveryLoad;
  qty: number;
  /** English name used in the reason text, e.g. "Big pot". */
  label?: string;
}

/** Bike or car for the whole cart. Any heavy item, more than 4 pots, or more than 10 small items = car. */
export function vehicleFor(lines: LoadLine[]): { vehicle: Vehicle; reason: string } {
  const heavy = lines.filter((l) => l.load === "heavy" && l.qty > 0);
  if (heavy.length > 0) {
    const text = heavy.map((l) => `${l.qty} ${l.label ?? "heavy item"}`).join(", ");
    return { vehicle: "car", reason: `Car: ${text}` };
  }
  const sum = (k: DeliveryLoad) => lines.filter((l) => l.load === k).reduce((n, l) => n + Math.max(0, l.qty), 0);
  const pots = sum("pot");
  if (pots > MAX_POTS_BIKE) return { vehicle: "car", reason: `Car: ${pots} pots` };
  const small = sum("small");
  if (small > MAX_SMALL_BIKE) return { vehicle: "car", reason: `Car: ${small} small items` };
  return { vehicle: "bike", reason: "Bike" };
}

/** Distance shown to the customer: one decimal. The fee is computed from this, so the shown km reproduces it. */
export const roundKm = (km: number) => Math.round(km * 10) / 10;

/** base + perKm x km for the vehicle, rounded to the nearest Rs 5. */
export function fee(vehicle: Vehicle, km: number, rates?: DeliveryRates): number {
  const r = withDeliveryDefaults(rates)[vehicle];
  return Math.round((r.base + r.perKm * roundKm(Math.max(0, km))) / 5) * 5;
}
