import { afterEach, describe, expect, it, vi } from "vitest";
import { deliveryLoad, fee, roundKm, vehicleFor } from "@/lib/delivery";
import { insidePokhara, pointInPolygon } from "@/lib/pokhara";
import { haversineKm, roadDistanceKm } from "@/lib/roadDistance";
import { NURSERY_GEO } from "@/config/site";

const opt = (key: string, load?: "heavy" | "pot" | "small" | "none") => ({ key, load });

describe("deliveryLoad", () => {
  it("plant fixed options default per spec", () => {
    expect(deliveryLoad(opt("pot-big"))).toBe("heavy");
    expect(deliveryLoad(opt("pot-small"))).toBe("pot");
    expect(deliveryLoad(opt("bag-small"))).toBe("small");
    expect(deliveryLoad(opt("bag-big-7in"))).toBe("small");
  });
  it("owner tag wins, including none", () => {
    expect(deliveryLoad(opt("pot-small", "none"))).toBe("none");
    expect(deliveryLoad(opt("25-kg-bag", "heavy"))).toBe("heavy");
  });
  it("untagged non-plant options count as small", () => {
    expect(deliveryLoad(opt("25-kg-bag"))).toBe("small");
  });
});

describe("vehicleFor", () => {
  it("empty cart and light cart go by bike", () => {
    expect(vehicleFor([])).toEqual({ vehicle: "bike", reason: "Bike" });
    expect(vehicleFor([{ load: "none", qty: 50 }]).vehicle).toBe("bike");
  });
  it("any heavy item means car, with the item in the reason", () => {
    expect(vehicleFor([{ load: "heavy", qty: 2, label: "Big pot" }])).toEqual({ vehicle: "car", reason: "Car: 2 big pots" });
    expect(vehicleFor([{ load: "heavy", qty: 1, label: "Big pot" }]).reason).toBe("Car: 1 big pot");
    expect(vehicleFor([{ load: "heavy", qty: 1, label: "Big pot" }, { load: "pot", qty: 6 }]).reason).toBe("Car: 1 big pot, 6 pots");
    expect(vehicleFor([{ load: "pot", qty: 5 }, { load: "small", qty: 11 }]).reason).toBe("Car: 5 pots, 11 small items");
    expect(vehicleFor([{ load: "small", qty: 1 }, { load: "heavy", qty: 1 }]).vehicle).toBe("car");
  });
  it("pots: 4 is bike, 5 is car (aggregated across lines)", () => {
    expect(vehicleFor([{ load: "pot", qty: 4 }]).vehicle).toBe("bike");
    expect(vehicleFor([{ load: "pot", qty: 5 }])).toEqual({ vehicle: "car", reason: "Car: 5 pots" });
    expect(vehicleFor([{ load: "pot", qty: 2 }, { load: "pot", qty: 2 }]).vehicle).toBe("bike");
    expect(vehicleFor([{ load: "pot", qty: 2 }, { load: "pot", qty: 3 }]).vehicle).toBe("car");
  });
  it("small: 10 is bike, 11 is car (aggregated)", () => {
    expect(vehicleFor([{ load: "small", qty: 10 }]).vehicle).toBe("bike");
    expect(vehicleFor([{ load: "small", qty: 11 }])).toEqual({ vehicle: "car", reason: "Car: 11 small items" });
    expect(vehicleFor([{ load: "small", qty: 6 }, { load: "small", qty: 5 }]).vehicle).toBe("car");
  });
  it("mixed: pots and small are counted separately, not summed", () => {
    expect(vehicleFor([{ load: "pot", qty: 4 }, { load: "small", qty: 10 }]).vehicle).toBe("bike");
    expect(vehicleFor([{ load: "pot", qty: 4 }, { load: "small", qty: 11 }]).vehicle).toBe("car");
    expect(vehicleFor([{ load: "pot", qty: 5 }, { load: "small", qty: 10 }]).vehicle).toBe("car");
    expect(vehicleFor([{ load: "none", qty: 99 }, { load: "pot", qty: 4 }]).vehicle).toBe("bike");
  });
});

describe("fee", () => {
  it("defaults: bike 50 + 25/km, car 150 + 60/km, nearest Rs 5", () => {
    expect(fee("bike", 0)).toBe(50);
    expect(fee("bike", 4)).toBe(150);
    expect(fee("bike", 4.2)).toBe(155); // 155
    expect(fee("car", 5)).toBe(450);
    expect(fee("car", 3.3)).toBe(350); // 348 -> 350
    expect(fee("bike", 1.1)).toBe(80); // 77.5 -> 80
  });
  it("rounds distance to 0.1 km first so the shown km reproduces the fee", () => {
    expect(roundKm(4.249)).toBe(4.2);
    expect(fee("bike", 4.249)).toBe(fee("bike", 4.2));
  });
  it("uses custom rates", () => {
    expect(fee("bike", 10, { bike: { base: 100, perKm: 10 }, car: { base: 1, perKm: 1 } })).toBe(200);
  });
  it("negative distance is clamped", () => {
    expect(fee("bike", -3)).toBe(50);
  });
});

describe("pokhara boundary", () => {
  const square = [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]];
  it("pointInPolygon (lng,lat rings)", () => {
    expect(pointInPolygon(5, 5, square)).toBe(true);
    expect(pointInPolygon(15, 5, square)).toBe(false);
    const hole = [...square, [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]];
    expect(pointInPolygon(5, 5, hole)).toBe(false);
    expect(pointInPolygon(2, 2, hole)).toBe(true);
  });
  it("known places", () => {
    expect(insidePokhara(NURSERY_GEO.latitude, NURSERY_GEO.longitude)).toBe(true);
    expect(insidePokhara(28.21, 83.96)).toBe(true); // Lakeside
    expect(insidePokhara(28.17, 84.09)).toBe(true); // Begnas, Lekhnath
    expect(insidePokhara(27.97, 84.27)).toBe(false); // Damauli
    expect(insidePokhara(27.7, 85.32)).toBe(false); // Kathmandu
    expect(insidePokhara(NaN, 84)).toBe(false);
  });
});

describe("roadDistanceKm", () => {
  afterEach(() => vi.unstubAllGlobals());
  const a = { lat: 28.1928, lng: 84.019 }, b = { lat: 28.21, lng: 83.96 };
  it("reads routes[0].distance in metres and sends lng,lat", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ code: "Ok", routes: [{ distance: 7350 }] })));
    vi.stubGlobal("fetch", f);
    expect(await roadDistanceKm(a, b)).toEqual({ km: 7.35, routed: true });
    const url = String((f.mock.calls[0] as unknown[])[0]);
    expect(url).toContain("84.019,28.1928;83.96,28.21");
    expect(url).toContain("overview=false");
    expect(((f.mock.calls[0] as unknown[])[1] as RequestInit).headers).toHaveProperty("user-agent");
  });
  it("falls back to haversine x 1.3 on error, bad status, bad body", async () => {
    const expected = haversineKm(a, b) * 1.3;
    for (const f of [async () => { throw new Error("down"); }, async () => new Response("no", { status: 502 }), async () => new Response(JSON.stringify({ code: "NoRoute" }))]) {
      vi.stubGlobal("fetch", vi.fn(f));
      const r = await roadDistanceKm(a, b);
      expect(r.routed).toBe(false);
      expect(r.km).toBeCloseTo(expected, 6);
    }
  });
});

import { launchChecklist } from "@/app/admin/_lib/checklist";
import { defaultSettings } from "@/data/helpers";
describe("checklist delivery tags", () => {
  it("shows a row for untagged supply sizes", () => {
    const labels = launchChecklist({ settings: defaultSettings(), telegramConfigured: true, referenceCount: 0, untaggedSupplyCount: 3 }).map((i) => i.label);
    expect(labels).toContain("3 supply sizes have no delivery tag");
    expect(launchChecklist({ settings: defaultSettings(), telegramConfigured: true, referenceCount: 0, untaggedSupplyCount: 1 }).map((i) => i.label)).toContain("1 supply size has no delivery tag");
  });
});
