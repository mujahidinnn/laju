import { GeoTag } from '../../core/models/types';

export type GpsError = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

/** One high-accuracy device fix. Rejects with a GpsError string. */
export function readGps(timeoutMs = 8000): Promise<GeoTag> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject('unsupported' satisfies GpsError);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), source: 'gps' }),
      (e) => reject((e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable') satisfies GpsError),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 15_000 },
    );
  });
}

/** Stable estimate within ~150 m of a point, for devices without GPS (demo only; always flagged `sim`). */
export function simulatedFix(base: { lat: number; lng: number }, seed: string): GeoTag {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = ((h >>> 0) % 1000) / 1000;
  const b = (((h >>> 10) >>> 0) % 1000) / 1000;
  return { lat: base.lat + (a - 0.5) * 0.002, lng: base.lng + (b - 0.5) * 0.002, source: 'sim' };
}

export const fmtCoord = (n: number, dp = 5) => n.toFixed(dp);
export const osmUrl = (g: { lat: number; lng: number }) => `https://www.openstreetmap.org/?mlat=${g.lat}&mlon=${g.lng}#map=17/${g.lat}/${g.lng}`;
