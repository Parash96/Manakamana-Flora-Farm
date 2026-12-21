import { NURSERY_GEO } from "@/config/site";

export interface LatLng { lat: number; lng: number }
export const NURSERY: LatLng = { lat: NURSERY_GEO.latitude, lng: NURSERY_GEO.longitude };

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const OSRM_BASE = "https://router.project-osrm.org/route/v1/driving";
const TIMEOUT_MS = 4000;

/**
 * Road distance in km from the OSRM public demo server (server-side only; best effort).
 * OSRM wants lng,lat. Any failure or timeout falls back to straight line x 1.3 with routed:false.
 */
export async function roadDistanceKm(from: LatLng, to: LatLng): Promise<{ km: number; routed: boolean }> {
  const fallback = { km: haversineKm(from, to) * 1.3, routed: false };
  try {
    const url = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "manakamana-flora-farm-delivery/1.0 (plant nursery, Pokhara)" },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { code?: string; routes?: { distance?: number }[] };
    const m = data.routes?.[0]?.distance;
    if (data.code !== "Ok" || typeof m !== "number" || !Number.isFinite(m) || m < 0) return fallback;
    return { km: m / 1000, routed: true };
  } catch {
    return fallback;
  }
}
