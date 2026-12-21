import { describe, expect, it } from "vitest";
import { orderTotal } from "@/lib/orderTotal";
import { withDeliveryDefaults, DEFAULT_DELIVERY_RATES } from "@/lib/deliveryRates";

describe("orders v2 contract", () => {
  it("orderTotal adds the delivery fee when present", () => {
    expect(orderTotal({ subtotal: 1200 })).toBe(1200);
    expect(orderTotal({ subtotal: 1200, deliveryQuote: { fee: 175, vehicle: "bike", reason: "Bike", distanceKm: 5, lat: 28.2, lng: 84, routed: true } })).toBe(1375);
  });
  it("withDeliveryDefaults deep-fills partial rates", () => {
    expect(withDeliveryDefaults(undefined)).toEqual(DEFAULT_DELIVERY_RATES);
    expect(withDeliveryDefaults({ bike: { base: 60 } })).toEqual({ bike: { base: 60, perKm: 25 }, car: { base: 150, perKm: 60 } });
    expect(withDeliveryDefaults({ car: { perKm: -3 } }).car.perKm).toBe(60);
  });
});
