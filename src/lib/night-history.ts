import { getHRV, getRHR, getSleepDuration } from "@/lib/data-extractors";
import type { RechargeNight, SleepNight } from "@/types/polar";

/**
 * One compact record per night, keyed by the morning's date (Polar's own
 * convention). Polar only lists about the last month of sleep and Nightly
 * Recharge, so the server keeps these as they arrive and the HRV analysis
 * can look back further than Polar does.
 */
export interface NightRecord {
  hrv?: number;
  rhr?: number;
  /** Breaths per minute. */
  br?: number;
  sleepH?: number;
  /** Local time you fell asleep, "HH:MM". */
  bed?: string;
}
export type NightHistory = Record<string, NightRecord>;

const MAX_NIGHTS = 4000;

function recharges(data: unknown): RechargeNight[] {
  const d = data as { recharges?: RechargeNight[]; nightly_recharges?: RechargeNight[] } | null;
  return d?.recharges ?? d?.nightly_recharges ?? (Array.isArray(data) ? (data as RechargeNight[]) : []);
}
function sleeps(data: unknown): SleepNight[] {
  const d = data as { nights?: SleepNight[] } | null;
  return Array.isArray(d?.nights) ? d!.nights : [];
}

export function mergeRecharge(h: NightHistory, data: unknown): NightHistory {
  const out = { ...h };
  for (const n of recharges(data)) {
    const date = (n.date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const hrv = getHRV(n);
    const rhr = getRHR(n);
    const br = n.breathing_rate_avg ?? n.breathing_rate;
    out[date] = { ...out[date], ...(hrv ? { hrv } : {}), ...(rhr ? { rhr } : {}), ...(br ? { br } : {}) };
  }
  return trim(out);
}

export function mergeSleep(h: NightHistory, data: unknown): NightHistory {
  const out = { ...h };
  for (const n of sleeps(data)) {
    const date = (n.date || n.sleep_end_time || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const sleepH = getSleepDuration(n);
    const bed = /T(\d{2}):(\d{2})/.exec(n.sleep_start_time || n.start_time || "");
    out[date] = { ...out[date], ...(sleepH ? { sleepH } : {}), ...(bed ? { bed: `${bed[1]}:${bed[2]}` } : {}) };
  }
  return trim(out);
}

function trim(h: NightHistory): NightHistory {
  const dates = Object.keys(h).sort();
  if (dates.length <= MAX_NIGHTS) return h;
  const keep = new Set(dates.slice(-MAX_NIGHTS));
  return Object.fromEntries(Object.entries(h).filter(([d]) => keep.has(d)));
}
