import type { SportFamily, WorkoutDetail } from "@/lib/workouts";

/** A simplified route for the all-routes heatmap: at most ~120 points. */
export interface RouteLine {
  id: string;
  family: SportFamily;
  date: string;
  pts: [number, number][];
}

export function simplifyRoute(d: WorkoutDetail, max = 120): RouteLine | null {
  if (d.route.length < 2) return null;
  const step = Math.max(1, Math.ceil(d.route.length / max));
  const pts: [number, number][] = [];
  d.route.forEach((p, i) => {
    if (i % step === 0 || i === d.route.length - 1) pts.push([Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5]);
  });
  return { id: d.id, family: d.family, date: d.startTime.slice(0, 10), pts };
}

// ── Web Mercator view that fits a set of points ─────────────────────────

export interface MapView {
  W: number;
  H: number;
  project: (lat: number, lon: number) => { x: number; y: number };
  tiles: { key: string; src: string; left: number; top: number; size: number }[];
}

const world = (lat: number, lon: number, z: number) => {
  const n = 256 * 2 ** z;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};

/** Fits the given bounds; tiles from the next whole zoom, drawn slightly smaller so they stay sharp. */
export function fitView(bounds: { n: number; s: number; e: number; w: number }, W = 800, H = 520, pad = 24): MapView {
  const a0 = world(bounds.n, bounds.w, 0);
  const b0 = world(bounds.s, bounds.e, 0);
  const fit = Math.min((W - pad * 2) / Math.max(1e-9, b0.x - a0.x), (H - pad * 2) / Math.max(1e-9, b0.y - a0.y));
  const zf = Math.min(16, Math.log2(fit));
  const z = Math.max(2, Math.min(16, Math.ceil(zf)));
  const scale = 2 ** (zf - z);
  const nw = world(bounds.n, bounds.w, z);
  const se = world(bounds.s, bounds.e, z);
  const ox = ((nw.x + se.x) / 2) * scale - W / 2;
  const oy = ((nw.y + se.y) / 2) * scale - H / 2;
  const T = 256 * scale;
  const tiles: MapView["tiles"] = [];
  const max = 2 ** z;
  for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + W) / T); tx++) {
    for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + H) / T); ty++) {
      if (ty < 0 || ty >= max) continue;
      const wx = ((tx % max) + max) % max;
      tiles.push({ key: `${z}/${tx}/${ty}`, src: `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`, left: tx * T - ox, top: ty * T - oy, size: T });
    }
  }
  return {
    W,
    H,
    tiles,
    project: (lat, lon) => {
      const p = world(lat, lon, z);
      return { x: p.x * scale - ox, y: p.y * scale - oy };
    },
  };
}

/** Bounds around where most of your routes are (5th–95th percentile), so one trip away doesn't zoom the map out to a whole country. */
export function coreBounds(lines: RouteLine[]) {
  const lats = lines.flatMap((l) => l.pts.map((p) => p[0])).sort((a, b) => a - b);
  const lons = lines.flatMap((l) => l.pts.map((p) => p[1])).sort((a, b) => a - b);
  if (!lats.length) return null;
  const q = (xs: number[], p: number) => xs[Math.min(xs.length - 1, Math.floor(p * (xs.length - 1)))];
  return { s: q(lats, 0.03), n: q(lats, 0.97), w: q(lons, 0.03), e: q(lons, 0.97) };
}
