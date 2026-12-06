import type {
  SleepNight,
  RechargeNight,
  ActivityDay,
  HeartRateSample,
} from "@/types/polar";
import type { WeightEntry } from "@/types/weight";

// Mirrors Polar's real ISO-8601 duration field ("PT8H58M") — the inverse of
// parseIso8601DurationMinutes in data-extractors.ts.
function formatIso8601DurationMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  return `PT${h}H${m}M`;
}

// Field names below match Polar's real /v3/users/sleep response exactly (no
// single "total duration" field — it's the sum of the sleep-stage seconds),
// so demo mode exercises the same extraction logic real data does.
export function generateDemoSleep(days: number, end?: string): SleepNight[] {
  const nights: SleepNight[] = [];
  const now = end ? new Date(end + "T12:00:00") : new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().split("T")[0];
    const totalSec = Math.round((5.5 + Math.random() * 3) * 3600);
    const light_sleep = Math.round(totalSec * 0.58);
    const deep_sleep = Math.round(totalSec * 0.2);
    const rem_sleep = Math.round(totalSec * 0.2);
    const unrecognized_sleep_stage = totalSec - light_sleep - deep_sleep - rem_sleep;
    // The previous formula (50 + hours*8 + noise up to 15) saturated at the
    // Math.min(100, ...) ceiling for nearly every value of hours (5.5-8.5),
    // making the chart look pinned at 100 with one "inexplicable" dip
    // whenever the random noise happened to land low. This keeps the same
    // "more sleep scores higher" trend but with real headroom below 100,
    // matching the spread seen in real Polar sleep scores (roughly 45-90).
    const score = Math.max(40, Math.min(95, Math.round(55 + (totalSec / 3600) * 3 + (Math.random() - 0.4) * 26)));
    nights.push({
      date: dateStr,
      sleep_start_time: `${dateStr}T23:00:00`,
      sleep_end_time: `${dateStr}T${String(Math.floor(6 + Math.random() * 3)).padStart(2, "0")}:${String(Math.floor(Math.random() * 60)).padStart(2, "0")}:00`,
      light_sleep,
      deep_sleep,
      rem_sleep,
      unrecognized_sleep_stage,
      sleep_score: score,
    });
  }
  return nights;
}

// Field names below match Polar's real /v3/users/nightly-recharge response —
// heart_rate_avg/heart_rate_variability_avg (not resting_heart_rate/
// heart_rate_variability), and nightly_recharge_status on Polar's real 1
// (very poor) – 6 (very good) scale, not a 0-100 score.
export function generateDemoRecharge(days: number, end?: string): RechargeNight[] {
  const nights: RechargeNight[] = [];
  const now = end ? new Date(end + "T12:00:00") : new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const hrv = 40 + Math.round(Math.random() * 40);
    nights.push({
      date: d.toISOString().split("T")[0],
      heart_rate_variability_avg: hrv,
      heart_rate_avg: 50 + Math.round(Math.random() * 15),
      ans_charge: +(-10 + Math.random() * 20).toFixed(1),
      nightly_recharge_status: Math.min(6, Math.max(1, Math.round(1 + Math.random() * 5))),
      breathing_rate_avg: +(12 + Math.random() * 6).toFixed(1),
    });
  }
  return nights;
}

// Field names below match Polar's real /v3/users/activities response — a
// bare array (see ActivityData's union type) with active_duration as an
// ISO-8601 duration string, not a plain "active_minutes" number.
export function generateDemoActivity(days: number, end?: string): ActivityDay[] {
  const activities: ActivityDay[] = [];
  const now = end ? new Date(end + "T12:00:00") : new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const steps = isWeekend ? 12000 + Math.round(Math.random() * 8000) : 6000 + Math.round(Math.random() * 6000);
    const activeMinutes = Math.round(steps * 0.008);
    activities.push({
      start_time: `${d.toISOString().split("T")[0]}T00:00`,
      steps,
      calories: Math.round(steps * 0.06 + 1400),
      active_calories: Math.round(steps * 0.04 + Math.random() * 100),
      active_duration: formatIso8601DurationMinutes(activeMinutes),
    });
  }
  return activities;
}

export function generateDemoHeartRateSamples(dateStr: string): HeartRateSample[] {
  const samples: HeartRateSample[] = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 5) {
      let hr: number;
      if (h >= 23 || h <= 6) hr = 52 + Math.round(Math.random() * 6);
      else if (h >= 7 && h <= 9) hr = 75 + Math.round(Math.random() * 15);
      else if (h >= 12 && h <= 13) hr = 68 + Math.round(Math.random() * 10);
      else if (h >= 17 && h <= 19) hr = 85 + Math.round(Math.random() * 25);
      else hr = 60 + Math.round(Math.random() * 12);

      samples.push({
        datetime: `${dateStr}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`,
        "heart-rate": hr,
      });
    }
  }
  return samples;
}

// One entry every ~7 days over the requested range, with a gentle downward
// drift plus noise — a weekly weigh-in log, not a daily metric.
export function generateDemoWeight(days: number): WeightEntry[] {
  const entries: WeightEntry[] = [];
  const now = new Date();
  const startKg = 78;
  for (let i = days - 1; i >= 0; i -= 7) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const weeksElapsed = (days - 1 - i) / 7;
    const weightKg = +(startKg - weeksElapsed * 0.15 + (Math.random() - 0.5) * 0.6).toFixed(1);
    const dateStr = d.toISOString().split("T")[0];
    entries.push({ date: dateStr, weightKg, createdAt: `${dateStr}T08:00:00Z` });
  }
  return entries;
}

export function generateDemoHRDay(dateStr: string) {
  return {
    date: dateStr,
    samples: generateDemoHeartRateSamples(dateStr),
  };
}
