import boundary from "@/data/pokhara-boundary.json";

/**
 * Pokhara Metropolitan City outline, simplified. Source: OpenStreetMap relation 6104486
 * (via Nominatim, polygon_threshold=0.0005). (c) OpenStreetMap contributors, ODbL 1.0.
 * https://www.openstreetmap.org/copyright
 */
type Ring = number[][]; // [lng, lat]
const polygons = (boundary.geometry.coordinates as unknown as Ring[][]);

/** Ray casting on a single ring ([lng, lat] pairs). */
export function pointInRing(lat: number, lng: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Polygon = outer ring followed by holes. */
export function pointInPolygon(lat: number, lng: number, poly: Ring[]): boolean {
  if (!poly[0] || !pointInRing(lat, lng, poly[0])) return false;
  return !poly.slice(1).some((h) => pointInRing(lat, lng, h));
}

const M_PER_DEG = 111_320;

/** Metres from a point to a segment, on a local flat approximation (fine at city scale). */
function distToSegmentM(lat: number, lng: number, a: number[], b: number[]): number {
  const kx = Math.cos((lat * Math.PI) / 180) * M_PER_DEG;
  const px = (lng - a[0]) * kx, py = (lat - a[1]) * M_PER_DEG;
  const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * M_PER_DEG;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
  return Math.hypot(px - t * dx, py - t * dy);
}

export const EDGE_TOLERANCE_M = 300;

/** Inside Pokhara, or within 300 m of its edge (the outline is simplified, so edge wards can be clipped). */
export function insidePokhara(lat: number, lng: number, tolM = EDGE_TOLERANCE_M): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (polygons.some((p) => pointInPolygon(lat, lng, p))) return true;
  for (const p of polygons) {
    const ring = p[0];
    for (let i = 0; i < ring.length - 1; i++) if (distToSegmentM(lat, lng, ring[i], ring[i + 1]) <= tolM) return true;
  }
  return false;
}
