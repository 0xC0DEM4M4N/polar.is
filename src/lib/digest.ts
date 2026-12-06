import type { RechargeNight, SleepNight, ActivityDay } from "@/types/polar";
import { getHRV, getRHR, getSleepDuration, getSteps } from "@/lib/data-extractors";

export interface MetricStat {
  label: string;
  unit: string;
  thisWeekAvg: number;
  lastWeekAvg: number;
  pctChange: number;
  favorable: boolean; // whether a rise in this metric is the "good" direction
  // Day(s) in the current week whose value deviated most from last week's
  // average, in the same direction as the overall change — the "mostly
  // Tuesday-Thursday" detail a flat average alone doesn't convey.
  notableDays: string[];
}

export interface WeeklyStats {
  hasEnoughData: boolean;
  metrics: MetricStat[];
}

function dateKey(v: string | undefined): string {
  return (v || "").slice(0, 10);
}

function weekdayName(dateStr: string): string {
  return new Date(dateStr + "T12:00:00").toLocaleDateString(undefined, { weekday: "long" });
}

function buildMetricStat(
  label: string,
  unit: string,
  favorable: boolean,
  last7: string[],
  prev7: string[],
  valueByDate: Map<string, number>
): MetricStat | null {
  const thisWeekVals = last7.map((d) => valueByDate.get(d)).filter((v): v is number => v != null && v > 0);
  const prevWeekVals = prev7.map((d) => valueByDate.get(d)).filter((v): v is number => v != null && v > 0);
  if (thisWeekVals.length < 3 || prevWeekVals.length < 3) return null;

  const thisWeekAvg = thisWeekVals.reduce((a, b) => a + b, 0) / thisWeekVals.length;
  const lastWeekAvg = prevWeekVals.reduce((a, b) => a + b, 0) / prevWeekVals.length;
  const pctChange = lastWeekAvg ? ((thisWeekAvg - lastWeekAvg) / lastWeekAvg) * 100 : 0;

  // Days moving in the same direction as the overall change, ranked by how
  // far they sit from last week's average — the two biggest contributors.
  const direction = thisWeekAvg >= lastWeekAvg ? 1 : -1;
  const deviations = last7
    .map((d) => {
      const v = valueByDate.get(d);
      if (v == null) return null;
      return { date: d, deviation: (v - lastWeekAvg) * direction };
    })
    .filter((x): x is { date: string; deviation: number } => x != null && x.deviation > 0)
    .sort((a, b) => b.deviation - a.deviation)
    .slice(0, 2)
    .map((x) => weekdayName(x.date));

  return { label, unit, thisWeekAvg, lastWeekAvg, pctChange, favorable, notableDays: deviations };
}

export function computeWeeklyStats(
  days: string[],
  rechargeList: RechargeNight[],
  sleepList: SleepNight[],
  activityList: ActivityDay[]
): WeeklyStats {
  if (days.length < 14) return { hasEnoughData: false, metrics: [] };

  const last14 = days.slice(-14);
  const last7 = last14.slice(-7);
  const prev7 = last14.slice(0, 7);

  const hrvByDate = new Map(rechargeList.map((r) => [dateKey(r.date), getHRV(r)]));
  const rhrByDate = new Map(rechargeList.map((r) => [dateKey(r.date), getRHR(r)]));
  const sleepByDate = new Map(sleepList.map((s) => [dateKey(s.date || s.sleep_start_time), getSleepDuration(s)]));
  const stepsByDate = new Map(activityList.map((a) => [dateKey(a.date || a.start_time), getSteps(a)]));

  const metrics = [
    buildMetricStat("HRV", "ms", true, last7, prev7, hrvByDate),
    buildMetricStat("resting heart rate", "bpm", false, last7, prev7, rhrByDate),
    buildMetricStat("sleep", "h", true, last7, prev7, sleepByDate),
    buildMetricStat("steps", "", true, last7, prev7, stepsByDate),
  ].filter((m): m is MetricStat => m != null);

  return { hasEnoughData: metrics.length > 0, metrics };
}

// Used when Workers AI isn't reachable (local dev without the binding, or a
// failed request) — same underlying numbers, just template sentences
// instead of model-phrased ones.
export function digestFallbackText(stats: WeeklyStats): string {
  if (!stats.hasEnoughData) return "Not enough data yet to compare this week against last.";

  const sentences = stats.metrics.map((m) => {
    const isFlat = Math.abs(m.pctChange) < 2;
    const dir = m.pctChange > 0 ? "up" : "down";
    const dayNote = m.notableDays.length ? `, mostly ${m.notableDays.join(" and ")}` : "";
    const valueStr = m.unit ? `${m.thisWeekAvg.toFixed(1)}${m.unit}` : Math.round(m.thisWeekAvg).toLocaleString();
    if (isFlat) return `Your ${m.label} held steady at ${valueStr} this week.`;
    return `Your ${m.label} averaged ${valueStr}, ${Math.abs(m.pctChange).toFixed(0)}% ${dir} vs last week${dayNote}.`;
  });

  return sentences.join(" ");
}
