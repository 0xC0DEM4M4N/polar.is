import { SAMPLE, type WorkoutDetail, type SportFamily } from "@/lib/workouts";

/**
 * The few numbers per session that the cross-session features need (records,
 * training balance, usual routes), so they don't have to load every
 * session's full samples. Stored as KV metadata on the cached detail, which
 * caps it at 1 KB: keep it small.
 */
export interface SessionSummary {
  v: 1;
  /** Fastest time in seconds to cover each distance (metres) inside the session. */
  efforts: Record<string, number>;
  /** Seconds in heart-rate zones 1-2 and 3-5 (null without zone data). */
  easySec: number | null;
  hardSec: number | null;
  /** Route fingerprint from the privacy-trimmed route, ~100 m precision. */
  start: [number, number] | null;
  end: [number, number] | null;
  distM: number | null;
}

export const EFFORT_DISTANCES: Partial<Record<SportFamily, number[]>> = {
  run: [1000, 5000, 10000, 21097],
  ride: [10000, 40000],
};

/** Fastest window covering each target distance, from the distance samples. */
export function bestEfforts(d: WorkoutDetail): Record<string, number> {
  const targets = EFFORT_DISTANCES[d.family];
  const dist = d.samples.find((s) => s.type === SAMPLE.DISTANCE);
  if (!targets || !dist) return {};
  // Carry the last known value over gaps so the two pointers stay monotonic.
  const data: number[] = [];
  let last = 0;
  for (const v of dist.data) {
    if (v != null && v >= last) last = v;
    data.push(last);
  }
  const out: Record<string, number> = {};
  for (const target of targets) {
    if (data[data.length - 1] < target) continue;
    let best = Infinity;
    let j = 0;
    for (let i = 0; i < data.length; i++) {
      while (j < i && data[i] - data[j + 1] >= target) j++;
      if (data[i] - data[j] >= target) {
        // Interpolate inside the last sample interval so a 5 s recording
        // rate doesn't round every effort to the next 5 s.
        const over = data[i] - data[j] - target;
        const step = data[i] - data[i - 1] || 1;
        const t = (i - j) * dist.rate - (over / step) * dist.rate;
        if (t < best) best = t;
      }
    }
    if (Number.isFinite(best) && best > 0) out[String(target)] = Math.round(best);
  }
  return out;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function summarizeDetail(d: WorkoutDetail): SessionSummary {
  const zoned = d.zones.reduce((a, z) => a + z.seconds, 0);
  const easy = d.zones.filter((z) => z.index <= 2).reduce((a, z) => a + z.seconds, 0);
  const first = d.route[0];
  const lastPt = d.route[d.route.length - 1];
  return {
    v: 1,
    efforts: bestEfforts(d),
    easySec: zoned ? Math.round(easy) : null,
    hardSec: zoned ? Math.round(zoned - easy) : null,
    start: first ? [round3(first.lat), round3(first.lon)] : null,
    end: lastPt ? [round3(lastPt.lat), round3(lastPt.lon)] : null,
    distM: d.distanceM ? Math.round(d.distanceM) : null,
  };
}
