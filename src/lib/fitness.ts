import type { Workout } from "@/lib/workouts";
import type { SessionSummary } from "@/lib/session-summary";

/**
 * "Am I getting fitter?" and friends. Everything here is computed from your
 * own sessions; nothing is estimated by a model.
 */

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
function median(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN;
}

/** Monday of the week containing `date` (YYYY-MM-DD). */
export function weekStart(date: string): string {
  const d = new Date(date.slice(0, 10) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return iso(d);
}

export interface Point {
  date: string;
  value: number;
}

/** Polar's Running Index (a VO2max estimate) per run, oldest first. */
export function runningIndexSeries(workouts: Workout[]): Point[] {
  return workouts
    .filter((w) => w.family === "run" && w.runningIndex)
    .map((w) => ({ date: w.startTime.slice(0, 10), value: w.runningIndex! }))
    .reverse();
}

/**
 * Metres covered per heartbeat on easier runs (average HR at or below your
 * median). Rising means more speed for the same effort, the clearest sign
 * of improving aerobic fitness. Hard sessions are left out so a tempo week
 * doesn't read as a fitness change.
 */
export function efficiencySeries(workouts: Workout[]): Point[] {
  const runs = workouts.filter((w) => w.family === "run" && w.hrAvg && w.distanceM && w.durationSec);
  const cap = median(runs.map((w) => w.hrAvg!));
  return runs
    .filter((w) => w.hrAvg! <= cap)
    .map((w) => ({ date: w.startTime.slice(0, 10), value: w.distanceM! / (w.durationSec / 60) / w.hrAvg! }))
    .reverse();
}

/** Mean of the last `days` vs the `days` before that. */
export function compareWindows(series: Point[], days = 28, today = new Date()) {
  const t = today.getTime();
  const recent = series.filter((p) => t - new Date(p.date).getTime() < days * DAY).map((p) => p.value);
  const before = series
    .filter((p) => {
      const age = t - new Date(p.date).getTime();
      return age >= days * DAY && age < days * 2 * DAY;
    })
    .map((p) => p.value);
  if (recent.length < 2 || before.length < 2) return null;
  const now = mean(recent);
  const then = mean(before);
  return { now, then, pct: ((now - then) / then) * 100, n: recent.length + before.length };
}

/** Rolling mean over a trailing window of days, for a smooth trend line. */
export function rollingMean(series: Point[], days = 28): Point[] {
  return series.map((p) => {
    const end = new Date(p.date).getTime();
    const vals = series.filter((q) => {
      const tq = new Date(q.date).getTime();
      return tq <= end && end - tq < days * DAY;
    });
    return { date: p.date, value: mean(vals.map((q) => q.value)) };
  });
}

export type FitnessVerdict = "fitter" | "steady" | "dipping" | "unknown";

export function fitnessVerdict(ri: ReturnType<typeof compareWindows>, eff: ReturnType<typeof compareWindows>): FitnessVerdict {
  const signals = [ri && ri.pct, eff && eff.pct].filter((x): x is number => x != null);
  if (!signals.length) return "unknown";
  const up = signals.filter((p) => p >= 1.5).length;
  const down = signals.filter((p) => p <= -1.5).length;
  if (up && !down) return "fitter";
  if (down && !up) return "dipping";
  return "steady";
}

// ── Training balance ────────────────────────────────────────────────────

export interface WeekLoad {
  week: string;
  load: number;
  easySec: number;
  hardSec: number;
}

/** Training load and easy/hard time per week, oldest first, including empty weeks. */
export function weeklyLoad(workouts: Workout[], summaries: Record<string, SessionSummary>, weeks = 12, today = new Date()): WeekLoad[] {
  const out: WeekLoad[] = [];
  const thisWeek = weekStart(iso(today));
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(thisWeek + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - i * 7);
    out.push({ week: iso(d), load: 0, easySec: 0, hardSec: 0 });
  }
  const byWeek = new Map(out.map((w) => [w.week, w]));
  for (const w of workouts) {
    const row = byWeek.get(weekStart(w.startTime));
    if (!row) continue;
    row.load += w.trainingLoad ?? 0;
    const s = w.detailId ? summaries[w.detailId] : undefined;
    if (s?.easySec != null) row.easySec += s.easySec;
    if (s?.hardSec != null) row.hardSec += s.hardSec;
  }
  return out;
}

export type LoadStatus = "ramping" | "building" | "steady" | "lighter" | "unknown";

/**
 * Last 7 days of load against your average week over the last 28 days
 * (the acute:chronic ratio). Jumps well above 1.3 are when overuse
 * injuries tend to happen; well below 0.8 means you're easing off.
 */
export function loadBalance(workouts: Workout[], today = new Date()) {
  const t = today.getTime();
  const sum = (days: number) => workouts.filter((w) => t - new Date(w.startTime).getTime() < days * DAY).reduce((a, w) => a + (w.trainingLoad ?? 0), 0);
  const acute = sum(7);
  const chronic = sum(28) / 4;
  if (!chronic) return { acute, chronic, ratio: null as number | null, status: "unknown" as LoadStatus };
  const ratio = acute / chronic;
  const status: LoadStatus = ratio > 1.3 ? "ramping" : ratio > 1.1 ? "building" : ratio >= 0.8 ? "steady" : "lighter";
  return { acute, chronic, ratio, status };
}

// ── What sets up your best sessions ─────────────────────────────────────

export interface NightBefore {
  date: string; // the date of the session it precedes
  sleepH: number | null;
  hrv: number | null;
}

export interface SetupFinding {
  sessions: number;
  topSleepH: number | null;
  restSleepH: number | null;
  topHrv: number | null;
  restHrv: number | null;
  /** Which signals differ enough to mention. */
  sleepMatters: boolean;
  hrvMatters: boolean;
}

/**
 * Splits your runs into the most efficient third and the rest, and compares
 * the night before each: sleep and HRV. Needs at least 6 runs with data for
 * the night before. A difference has to clear a minimum size to count.
 */
export function bestSessionSetup(workouts: Workout[], nights: Map<string, NightBefore>): SetupFinding | null {
  const runs = workouts
    .filter((w) => w.family === "run" && w.hrAvg && w.distanceM && w.durationSec)
    .map((w) => ({ eff: w.distanceM! / (w.durationSec / 60) / w.hrAvg!, night: nights.get(w.startTime.slice(0, 10)) }))
    .filter((r) => r.night && (r.night.sleepH != null || r.night.hrv != null));
  if (runs.length < 6) return null;
  runs.sort((a, b) => b.eff - a.eff);
  const cut = Math.max(2, Math.round(runs.length / 3));
  const top = runs.slice(0, cut);
  const rest = runs.slice(cut);
  const avgOf = (xs: typeof runs, k: "sleepH" | "hrv") => {
    const v = xs.map((r) => r.night![k]).filter((x): x is number => x != null);
    return v.length ? mean(v) : null;
  };
  const f: SetupFinding = {
    sessions: runs.length,
    topSleepH: avgOf(top, "sleepH"),
    restSleepH: avgOf(rest, "sleepH"),
    topHrv: avgOf(top, "hrv"),
    restHrv: avgOf(rest, "hrv"),
    sleepMatters: false,
    hrvMatters: false,
  };
  f.sleepMatters = f.topSleepH != null && f.restSleepH != null && Math.abs(f.topSleepH - f.restSleepH) >= 0.3;
  f.hrvMatters = f.topHrv != null && f.restHrv != null && Math.abs(f.topHrv - f.restHrv) >= 3;
  return f;
}

// ── Race predictor ──────────────────────────────────────────────────────

/**
 * Race-time estimates from Polar's Running Index, treated as a VO2max
 * figure in Jack Daniels' and Jimmy Gilbert's oxygen-cost and endurance
 * equations. An estimate for a well-paced race on a flat course, not a
 * promise.
 */
export function predictRaceSec(runningIndex: number, metres: number): number {
  const vo2 = (v: number) => -4.6 + 0.182258 * v + 0.000104 * v * v; // v in m/min
  const pct = (t: number) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  let lo = (metres / 1000) * 2; // 2:00 /km
  let hi = (metres / 1000) * 15; // 15:00 /km
  for (let i = 0; i < 60; i++) {
    const t = (lo + hi) / 2;
    if (vo2(metres / t) / pct(t) > runningIndex) lo = t;
    else hi = t;
  }
  return Math.round(((lo + hi) / 2) * 60);
}

export const RACES = [
  { key: "5k", metres: 5000 },
  { key: "10k", metres: 10000 },
  { key: "half", metres: 21097.5 },
  { key: "marathon", metres: 42195 },
] as const;

/** A steady current Running Index: the median of your last five runs that have one. */
export function currentRunningIndex(workouts: Workout[]): number | null {
  const recent = workouts.filter((w) => w.family === "run" && w.runningIndex).slice(0, 5).map((w) => w.runningIndex!);
  return recent.length >= 2 ? Math.round(median(recent)) : null;
}
