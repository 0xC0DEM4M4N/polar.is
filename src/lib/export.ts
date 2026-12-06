import {
  extractSleep,
  extractRecharge,
  extractActivity,
  getSleepDuration,
  getSleepScore,
  getRHR,
  getHRV,
  getRechargeScore,
  getSteps,
  getCalories,
  getActiveMinutes,
} from "@/lib/data-extractors";
import type { SleepData, RechargeData, ActivityData } from "@/types/polar";
import type { WeightEntry } from "@/types/weight";

export interface ExportRow {
  date: string;
  sleepHours: number | null;
  sleepScore: number | null;
  hrvMs: number | null;
  rhrBpm: number | null;
  rechargeScore: number | null;
  steps: number | null;
  calories: number | null;
  activeMinutes: number | null;
  weightKg: number | null;
}

// Wide, one-row-per-date shape — every metric the dashboard shows, lined up
// by date rather than split across per-endpoint files, so the export can be
// opened straight in a spreadsheet without a join.
export function buildExportRows(
  days: string[],
  sleep: SleepData | null,
  recharge: RechargeData | null,
  activity: ActivityData | null,
  weight: WeightEntry[]
): ExportRow[] {
  const sleepList = extractSleep(sleep, days);
  const rechargeList = extractRecharge(recharge, days);
  const activityList = extractActivity(activity, days);

  const sleepByDate = new Map(sleepList.map((n) => [(n.date || n.sleep_start_time || "").slice(0, 10), n]));
  const rechargeByDate = new Map(rechargeList.map((r) => [(r.date || "").slice(0, 10), r]));
  const activityByDate = new Map(activityList.map((a) => [(a.date || a.start_time || "").slice(0, 10), a]));
  const weightByDate = new Map(weight.map((w) => [w.date, w]));

  const allDates = new Set([...days, ...weight.map((w) => w.date)]);

  return Array.from(allDates)
    .sort()
    .map((date) => {
      const night = sleepByDate.get(date);
      const rechargeNight = rechargeByDate.get(date);
      const activityDay = activityByDate.get(date);
      const weightEntry = weightByDate.get(date);
      return {
        date,
        sleepHours: night ? getSleepDuration(night) : null,
        sleepScore: night ? getSleepScore(night) || null : null,
        hrvMs: rechargeNight ? getHRV(rechargeNight) || null : null,
        rhrBpm: rechargeNight ? getRHR(rechargeNight) || null : null,
        rechargeScore: rechargeNight ? getRechargeScore(rechargeNight) || null : null,
        steps: activityDay ? getSteps(activityDay) || null : null,
        calories: activityDay ? getCalories(activityDay) || null : null,
        activeMinutes: activityDay ? getActiveMinutes(activityDay) || null : null,
        weightKg: weightEntry ? weightEntry.weightKg : null,
      };
    });
}

const CSV_COLUMNS: Array<[keyof ExportRow, string]> = [
  ["date", "date"],
  ["sleepHours", "sleep_hours"],
  ["sleepScore", "sleep_score"],
  ["hrvMs", "hrv_ms"],
  ["rhrBpm", "rhr_bpm"],
  ["rechargeScore", "recharge_score"],
  ["steps", "steps"],
  ["calories", "calories"],
  ["activeMinutes", "active_minutes"],
  ["weightKg", "weight_kg"],
];

export function rowsToCSV(rows: ExportRow[]): string {
  const header = CSV_COLUMNS.map(([, label]) => label).join(",");
  const lines = rows.map((row) => CSV_COLUMNS.map(([key]) => row[key] ?? "").join(","));
  return [header, ...lines].join("\n");
}

export function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
