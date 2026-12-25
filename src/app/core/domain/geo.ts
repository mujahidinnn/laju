export interface LatLng {
  lat: number;
  lng: number;
}

const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Moves `from` toward `to` by at most `km`. Reports whether it arrived. */
export function stepToward(from: LatLng, to: LatLng, km: number): { lat: number; lng: number; arrived: boolean } {
  const d = distanceKm(from, to);
  if (d <= km || d < 0.02) return { lat: to.lat, lng: to.lng, arrived: true };
  const f = km / d;
  return { lat: from.lat + (to.lat - from.lat) * f, lng: from.lng + (to.lng - from.lng) * f, arrived: false };
}

export function lerp(a: LatLng, b: LatLng, f: number): LatLng {
  const t = Math.min(1, Math.max(0, f));
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

/** Deterministic string hash in [0, 1). */
export function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Places an address near a city center. Real geocoding is out of scope, so the offset is derived from the text. */
export function geocode(center: LatLng, address: string): LatLng {
  const a = hash01(address) * Math.PI * 2;
  const r = 0.012 + hash01(address + '#') * 0.045;
  return { lat: center.lat + Math.sin(a) * r, lng: center.lng + Math.cos(a) * r * 1.05 };
}
