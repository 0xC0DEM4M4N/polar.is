import { shiftDay } from "@/lib/hrv-drivers";

/**
 * Trends: one job, "how am I changing?". Every metric is a daily series;
 * a window's value is the mean of its days. Totals that happen on some days
 * only (training load, sessions, distance, relaxation) count missing days as 0
 * and are shown per week.
 */

export type TrendGroup = "sleep" | "recovery" | "activity" | "training" | "mind" | "body";
export type Better = "higher" | "lower" | "target";

export interface TrendMetric {
  id: string;
  group: TrendGroup;
  unit: string;
  better: Better;
  /** Sum-like: missing days are 0, shown per week. */
  perWeek?: boolean;
  /** Measured now and then (weight): any reading in the window counts. */
  sparse?: boolean;
  decimals: number;
}

export const TREND_METRICS: TrendMetric[] = [
  { id: "sleepH", group: "sleep", unit: "h", better: "higher", decimals: 1 },
  { id: "sleepScore", group: "sleep", unit: "", better: "higher", decimals: 0 },
  { id: "hrv", group: "recovery", unit: "ms", better: "higher", decimals: 0 },
  { id: "rhr", group: "recovery", unit: "bpm", better: "lower", decimals: 0 },
  { id: "recharge", group: "recovery", unit: "", better: "higher", decimals: 0 },
  { id: "breathing", group: "recovery", unit: "br/min", better: "lower", decimals: 1 },
  { id: "steps", group: "activity", unit: "", better: "higher", decimals: 0 },
  { id: "activeMin", group: "activity", unit: "min", better: "higher", decimals: 0 },
  { id: "calories", group: "activity", unit: "kcal", better: "higher", decimals: 0 },
  { id: "load", group: "training", unit: "", better: "higher", perWeek: true, decimals: 0 },
  { id: "sessions", group: "training", unit: "", better: "higher", perWeek: true, decimals: 1 },
  { id: "distance", group: "training", unit: "km", better: "higher", perWeek: true, decimals: 1 },
  { id: "runningIndex", group: "training", unit: "", better: "higher", decimals: 0 },
  { id: "relax", group: "mind", unit: "min", better: "higher", perWeek: true, decimals: 0 },
  { id: "weight", group: "body", unit: "kg", better: "target", sparse: true, decimals: 1 },
];
export const metricById = (id: string) => TREND_METRICS.find((m) => m.id === id);

export const GROUP_COLORS: Record<TrendGroup, string> = {
  sleep: "#7C5CFF",
  recovery: "#12B3A0",
  activity: "#FF7A1A",
  training: "#0EA5E9",
  mind: "#C026D3",
  body: "#64748B",
};

export const PRESET_VIEWS: Record<string, string[]> = {
  allRound: ["sleepH", "sleepScore", "hrv", "rhr", "recharge", "weight", "steps", "activeMin", "load"],
  recovery: ["sleepH", "sleepScore", "hrv", "rhr", "recharge", "breathing", "relax"],
  training: ["load", "sessions", "distance", "runningIndex", "activeMin", "hrv", "rhr"],
};

export type Series = Map<string, number>; // date -> value
export type SeriesSet = Record<string, Series>;

export interface Window {
  from: string;
  to: string;
}

export function windows(range: number, end: string) {
  const period: Window = { from: shiftDay(end, -(range - 1)), to: end };
  const previous: Window = { from: shiftDay(period.from, -range), to: shiftDay(period.from, -1) };
  const normal: Window = { from: shiftDay(period.from, -90), to: shiftDay(period.from, -1) };
  const lastYear: Window = { from: shiftDay(period.from, -364), to: shiftDay(end, -364) };
  return { period, previous, normal, lastYear };
}

export function daysIn(w: Window): string[] {
  const out: string[] = [];
  for (let d = w.from; d <= w.to; d = shiftDay(d, 1)) out.push(d);
  return out;
}

/** Mean of a window, or null if there's too little data (a third of its days, at least 2). */
export function windowValue(m: TrendMetric, s: Series | undefined, w: Window, firstDate: string | null): number | null {
  if (!s) return null;
  const days = daysIn(w);
  if (m.perWeek) {
    // Only count days after the data starts, so a new account isn't "zero" for months.
    if (!firstDate || w.to < firstDate) return null;
    const live = days.filter((d) => d >= firstDate);
    if (live.length < Math.min(7, days.length)) return null;
    return (live.reduce((a, d) => a + (s.get(d) ?? 0), 0) / live.length) * 7;
  }
  const vals = days.map((d) => s.get(d)).filter((v): v is number => v != null && Number.isFinite(v));
  if (vals.length < (m.sparse ? 1 : Math.max(2, Math.ceil(days.length / 3)))) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/** Radar position: 1 = your normal; further out = better than usual. */
export function radarRatio(m: TrendMetric, value: number | null, normal: number | null, target: number | null): number | null {
  if (value == null || normal == null || normal === 0) return null;
  let r: number;
  if (m.better === "target") {
    if (target == null) r = value / normal;
    else {
      const base = Math.abs(normal - target);
      const now = Math.abs(value - target);
      r = 1 + (base - now) / Math.max(base, 1);
    }
  } else r = m.better === "lower" ? normal / value : value / normal;
  return Math.max(0.2, Math.min(1.6, r));
}

/** Change against the comparison, and whether it's in the good direction. */
export function change(m: TrendMetric, value: number | null, cmp: number | null, target: number | null) {
  if (value == null || cmp == null) return null;
  const diff = value - cmp;
  const pct = cmp !== 0 ? (diff / Math.abs(cmp)) * 100 : 0;
  let good: boolean | null;
  if (Math.abs(pct) < 1) good = null;
  else if (m.better === "target") good = target == null ? null : Math.abs(value - target) < Math.abs(cmp - target);
  else good = m.better === "higher" ? diff > 0 : diff < 0;
  return { diff, pct, good };
}

export function fmtValue(m: TrendMetric, v: number): string {
  if (m.id === "steps" || m.id === "calories") return Math.round(v).toLocaleString();
  return v.toFixed(m.decimals);
}

// ── Two-metric explorer ─────────────────────────────────────────────────

export function pairs(x: Series, y: Series, days: string[], lagY: boolean): [number, number][] {
  const out: [number, number][] = [];
  for (const d of days) {
    const a = x.get(d);
    const b = y.get(lagY ? shiftDay(d, 1) : d);
    if (a != null && b != null && Number.isFinite(a) && Number.isFinite(b)) out.push([a, b]);
  }
  return out;
}

export function regression(ps: [number, number][]) {
  const n = ps.length;
  if (n < 8) return null;
  const mx = ps.reduce((a, p) => a + p[0], 0) / n;
  const my = ps.reduce((a, p) => a + p[1], 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of ps) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (!sxx || !syy) return null;
  const r = sxy / Math.sqrt(sxx * syy);
  const slope = sxy / sxx;
  const strength = Math.abs(r) >= 0.5 ? "strong" : Math.abs(r) >= 0.3 ? "moderate" : Math.abs(r) >= 0.15 ? "weak" : "none";
  return { n, r, slope, intercept: my - slope * mx, strength } as const;
}

/** "HRV" stays "HRV"; "Sleep score" becomes "sleep score" mid-sentence. */
export function midSentence(label: string): string {
  return /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}
