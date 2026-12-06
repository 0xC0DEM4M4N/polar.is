/**
 * Privacy zones for GPS routes, like Strava's: the first and last stretch of
 * every route is removed before it's stored or shown, so a run that starts
 * at your door doesn't reveal where that door is.
 *
 * Applied on the server (proxy route) to Polar's raw exercise JSON, before
 * the detail is cached in KV, so the hidden part is never saved anywhere.
 * Samples (heart rate, speed, distance) are kept: they carry no location.
 */

export const PRIVACY_TRIM_METRES = 300;

/** Marker written onto trimmed JSON so a cached copy is never trimmed twice. */
const MARKER = "route_privacy_trim_m";

type RawPoint = { latitude?: number | string; longitude?: number | string };

function haversine(a: RawPoint, b: RawPoint): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const lat1 = toRad(Number(a.latitude));
  const lat2 = toRad(Number(b.latitude));
  const dLat = lat2 - lat1;
  const dLon = toRad(Number(b.longitude) - Number(a.longitude));
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Drops route points within `metres` (along the track) of the start and of the finish. */
export function trimRoute<T extends RawPoint>(route: T[], metres = PRIVACY_TRIM_METRES): T[] {
  if (route.length < 2) return [];
  const along = [0];
  for (let i = 1; i < route.length; i++) {
    const step = haversine(route[i - 1], route[i]);
    along.push(along[i - 1] + (Number.isFinite(step) ? step : 0));
  }
  const total = along[along.length - 1];
  // Too short to hide both ends and still show a meaningful middle: show no route at all.
  if (total <= metres * 2 + 200) return [];
  return route.filter((_, i) => along[i] >= metres && along[i] <= total - metres);
}

/** Applies the privacy zone to a raw Polar exercise object (either key style). Idempotent. */
export function applyRoutePrivacy(raw: Record<string, unknown>): Record<string, unknown> {
  if (raw[MARKER] != null || !Array.isArray(raw.route)) return raw;
  return { ...raw, route: trimRoute(raw.route as RawPoint[]), [MARKER]: PRIVACY_TRIM_METRES };
}

export function routeWasTrimmed(raw: Record<string, unknown>): number | null {
  const v = raw[MARKER];
  return typeof v === "number" ? v : null;
}
