"use client";

import type { DeliveryRates as Rates } from "@/data/types";
import { Field } from "./Field";
import { card } from "./ui";

const digits = (v: string) => Number(v.replace(/[^\d]/g, "").slice(0, 6) || 0);

/** Delivery charge = base + per-km x road distance, per vehicle. The server rounds the result to the nearest Rs 5. */
export function DeliveryRates({ value, onChange }: { value: Rates; onChange: (v: Rates) => void }) {
  const set = (vehicle: "bike" | "car", key: "base" | "perKm", v: string) =>
    onChange({ ...value, [vehicle]: { ...value[vehicle], [key]: digits(v) } });
  return (
    <section className={`${card} space-y-4`}>
      <h2 className="text-xl font-semibold">Delivery charges</h2>
      <p className="text-sm text-base/70">
        Delivery is inside Pokhara only. The charge is the base amount plus the rate per km of road from the nursery, rounded to the nearest Rs 5. Orders go by bike unless they have a heavy item, more than 4 pots, or more than 10 small items; then a car is used. Set each size&apos;s delivery load when you edit a plant or supply.
      </p>
      {(["bike", "car"] as const).map((v) => (
        <fieldset key={v} className="space-y-3 rounded-xl border border-base/15 p-3">
          <legend className="px-1 text-sm font-medium">{v === "bike" ? "Bike" : "Car"}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`${v === "bike" ? "Bike" : "Car"} base charge (Rs.)`} value={String(value[v].base)} onChange={(x) => set(v, "base", x)} inputMode="numeric" />
            <Field label={`${v === "bike" ? "Bike" : "Car"} charge per km (Rs.)`} value={String(value[v].perKm)} onChange={(x) => set(v, "perKm", x)} inputMode="numeric" />
          </div>
        </fieldset>
      ))}
    </section>
  );
}
