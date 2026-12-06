import {
  getHRV,
  getRHR,
  getSleepDuration,
  getSteps,
} from "@/lib/data-extractors";
import { avg } from "@/lib/formatters";
import type { ActivityDay, RechargeNight, SleepNight } from "@/types/polar";

/**
 * The "story" behind the Overview briefing, worked out from the data
 * itself. Nothing here is generated text: each item is a fact with its
 * numbers, and the component words it through the translation files.
 */

export type ReadinessBand = "push" | "steady" | "easy";

export function readinessBand(score: number): ReadinessBand {
  if (score >= 80) return "push";
  if (score >= 60) return "steady";
  return "easy";
}

/** HRV last night vs the period average, as a whole-number percentage. */
export function hrvVsAverage(hrv: number, hrvAvg: number): number | null {
  if (!hrv || !hrvAvg) return null;
  return Math.round(((hrv - hrvAvg) / hrvAvg) * 100);
}

export type Highlight =
  | { kind: "hrvBestRecent"; value: number; days: number }
  | { kind: "hrvBest"; value: number; date: string }
  | { kind: "sleepStreak"; nights: number }
  | { kind: "sleepNights"; count: number; total: number }
  | { kind: "stepsBest"; value: number; date: string }
  | { kind: "rhrLow"; value: number; date: string };

const SLEEP_GOAL_HOURS = 7;

function dateOf(entry: { date?: string; start_time?: string; sleep_start_time?: string }): string {
  return (entry.date || entry.sleep_start_time || entry.start_time || "").split("T")[0];
}

/** Up to `limit` highlights, best first, skipping any the data can't support. */
export function computeHighlights(
  sleepList: SleepNight[],
  rechargeList: RechargeNight[],
  activityList: ActivityDay[],
  limit = 3
): Highlight[] {
  const out: Highlight[] = [];

  // HRV: a personal best last night is the headline; otherwise the period's best night.
  const hrvs = rechargeList.map((r) => ({ v: getHRV(r), date: dateOf(r) })).filter((x) => x.v > 0);
  if (hrvs.length >= 3) {
    const best = hrvs.reduce((a, b) => (b.v > a.v ? b : a));
    const last = hrvs[hrvs.length - 1];
    if (last.v >= best.v) out.push({ kind: "hrvBestRecent", value: last.v, days: hrvs.length });
    else out.push({ kind: "hrvBest", value: best.v, date: best.date });
  }

  // Sleep: an unbroken run of 7h+ nights up to last night, else the count in the period.
  const hours = sleepList.map((s) => getSleepDuration(s)).filter((h) => h > 0);
  if (hours.length >= 3) {
    let streak = 0;
    for (let i = hours.length - 1; i >= 0 && hours[i] >= SLEEP_GOAL_HOURS; i--) streak++;
    if (streak >= 2) out.push({ kind: "sleepStreak", nights: streak });
    else out.push({ kind: "sleepNights", count: hours.filter((h) => h >= SLEEP_GOAL_HOURS).length, total: hours.length });
  }

  // Steps: the biggest day in the period.
  const steps = activityList.map((a) => ({ v: getSteps(a), date: dateOf(a) })).filter((x) => x.v > 0);
  if (steps.length >= 3) {
    const best = steps.reduce((a, b) => (b.v > a.v ? b : a));
    out.push({ kind: "stepsBest", value: best.v, date: best.date });
  }

  // Resting HR: the lowest night (lower is better).
  const rhrs = rechargeList.map((r) => ({ v: getRHR(r), date: dateOf(r) })).filter((x) => x.v > 0);
  if (rhrs.length >= 3) {
    const low = rhrs.reduce((a, b) => (b.v < a.v ? b : a));
    out.push({ kind: "rhrLow", value: low.v, date: low.date });
  }

  return out.slice(0, limit);
}

/** The last seven days of steps, for the "Your week" strip. */
export function lastSevenDaysSteps(activityList: ActivityDay[]): { date: string; steps: number }[] {
  return activityList.slice(-7).map((a) => ({ date: dateOf(a), steps: getSteps(a) }));
}

export { avg };
