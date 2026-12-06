import type {
  SleepData,
  RechargeData,
  ActivityData,
  HeartRateData,
  HeartRateDay,
  HeartRateSample,
  ActivitySamplesData,
  ActivitySamples,
  SleepNight,
  RechargeNight,
  ActivityDay,
  CardioLoadData,
} from "@/types/polar";
import { getDays, avg } from "@/lib/formatters";

export function extractSleep(data: SleepData | null, days: string[]): SleepNight[] {
  if (!data?.nights) return [];
  const nights = Array.isArray(data.nights) ? data.nights : [];
  return days
    .map((d) => {
      const n = nights.find((x) =>
        (x.date || x.sleep_start_time || "").startsWith(d)
      );
      return n;
    })
    .filter(Boolean) as SleepNight[];
}

export function extractRecharge(data: RechargeData | null, days: string[]): RechargeNight[] {
  if (!data) return [];
  const nights =
    (data.recharges || data.nightly_recharges || []) as RechargeNight[];
  return days
    .map((d) => {
      const n = nights.find((x) => (x.date || "").startsWith(d));
      return n;
    })
    .filter(Boolean) as RechargeNight[];
}

export function extractActivity(data: ActivityData | null, days: string[]): ActivityDay[] {
  if (!data) return [];
  // Polar's real /v3/users/activities response is a bare array, not
  // { activities: [...] } — demo data and this wrapped shape are both
  // supported so either source works without the caller caring which.
  const acts = Array.isArray(data) ? data : Array.isArray(data.activities) ? data.activities : [];
  return days
    .map((d) => {
      const a = acts.find((x) => (x.date || x.start_time || "").startsWith(d));
      return a;
    })
    .filter(Boolean) as ActivityDay[];
}

// The app fetches sleep/recharge/activity once per session (AccessLink's
// rolling window, whatever that happens to be) and filters it client-side
// per selected range — there's no way to ask Polar for a different window
// after the fact. So "data that exists" for a custom date-range picker
// means whatever date span actually showed up in that one fetch, not an
// arbitrary open-ended range the UI would just render blank for.
export function getAvailableDateBounds(
  sleep: SleepData | null,
  recharge: RechargeData | null,
  activity: ActivityData | null
): { min: string; max: string } | null {
  const dates: string[] = [];

  const nights = Array.isArray(sleep?.nights) ? sleep!.nights! : [];
  nights.forEach((n) => {
    const d = (n.date || n.sleep_start_time || "").slice(0, 10);
    if (d) dates.push(d);
  });

  const recharges = (recharge?.recharges || recharge?.nightly_recharges || []) as RechargeNight[];
  recharges.forEach((r) => {
    const d = (r.date || "").slice(0, 10);
    if (d) dates.push(d);
  });

  const acts = Array.isArray(activity)
    ? activity
    : Array.isArray(activity?.activities)
      ? activity!.activities!
      : [];
  acts.forEach((a) => {
    const d = (a.date || a.start_time || "").slice(0, 10);
    if (d) dates.push(d);
  });

  if (!dates.length) return null;
  dates.sort();
  return { min: dates[0], max: dates[dates.length - 1] };
}

export function getSleepDuration(night: SleepNight): number {
  // Polar's real Sleep API has no single "total duration" field — it only
  // reports the sleep-stage breakdown, so duration is their sum. The
  // sleep_time_total/total_sleep_time/sleep_duration aliases below only
  // exist for demo data and other API shapes that do send a precomputed total.
  const stageSum =
    (night.light_sleep ?? 0) + (night.deep_sleep ?? 0) + (night.rem_sleep ?? 0) + (night.unrecognized_sleep_stage ?? 0);
  const total =
    night.sleep_time_total ??
    night["sleep-time-total"] ??
    night.total_sleep_time ??
    night.sleep_duration ??
    (stageSum || 0);
  return total ? +(total / 3600).toFixed(1) : 0;
}

// Polar's stage fields are seconds; converted to hours for charting
// alongside getSleepDuration, which is already hours.
export function getSleepStages(night: SleepNight): { deep: number; light: number; rem: number; awake: number } {
  const toHours = (sec?: number) => (sec ? +(sec / 3600).toFixed(2) : 0);
  return {
    deep: toHours(night.deep_sleep),
    light: toHours(night.light_sleep),
    rem: toHours(night.rem_sleep),
    awake: toHours(night.unrecognized_sleep_stage),
  };
}

export function getSleepScore(night: SleepNight): number {
  return night.sleep_score ?? night.score ?? 0;
}

export function getRHR(night: RechargeNight): number {
  // heart_rate_avg is Polar's real nightly-recharge field; the rest are
  // aliases for demo data / other API shapes.
  return (
    night.heart_rate_avg ??
    night.resting_heart_rate ??
    night.rhr ??
    night["resting-heart-rate"] ??
    0
  );
}

export function getHRV(night: RechargeNight): number {
  return (
    night.heart_rate_variability_avg ??
    night.heart_rate_variability ??
    night.hrv ??
    night["heart-rate-variability"] ??
    0
  );
}

// Polar's real nightly-recharge response has no 0-100 "score" field, only
// nightly_recharge_status on a 1 (very poor) – 6 (very good) scale. Map it
// onto 0-100 so it displays consistently alongside sleep/HRV scores.
export function getRechargeScore(night: RechargeNight): number {
  if (night.nightly_recharge_status != null) {
    return Math.round((night.nightly_recharge_status / 6) * 100);
  }
  return night.nightly_recharge_score ?? night.recharge_score ?? night["nightly-recharge-score"] ?? 0;
}

export function getSteps(day: ActivityDay): number {
  return day.steps ?? 0;
}

export function getCalories(day: ActivityDay): number {
  return day.active_calories ?? day.calories ?? 0;
}

// Polar's real activity response has no plain-number minutes field — active
// time comes as an ISO-8601 duration string ("PT8H58M", "PT1H12M30S").
function parseIso8601DurationMinutes(duration: string): number {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(duration);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return Math.round(hours * 60 + minutes + seconds / 60);
}

export function getActiveMinutes(day: ActivityDay): number {
  if (day.active_minutes != null) return day.active_minutes;
  if (day.active_time != null) return day.active_time;
  return day.active_duration ? parseIso8601DurationMinutes(day.active_duration) : 0;
}

// Polar's cardio-load response is a per-day array; take the most recent
// entry and derive a 0-100 readiness contribution from cardio_load_ratio
// (current load relative to tolerance — 0 means no recent load, so no
// strain to recover from). A negative ratio means Polar couldn't compute
// one yet, so there's nothing usable for that day.
export function getCardioLoadScore(data: CardioLoadData | null): number | null {
  if (!data || !data.length) return null;
  const latest = data[data.length - 1];
  const ratio = latest.cardio_load_ratio;
  if (ratio == null || ratio < 0) return null;
  return Math.max(0, Math.min(100, 100 - ratio * 100));
}

// Shared with both Insights (where it's the main gauge) and Overview (a
// small badge linking through) so the two never drift into showing two
// different numbers for the same thing.
export function getReadiness(params: {
  sleepScore: number;
  hrv: number;
  hrvAvg: number;
  rhr: number;
  loadScore: number | null;
}): number {
  const { sleepScore, hrv, hrvAvg, rhr, loadScore } = params;
  const hrvRatio = hrvAvg > 0 ? Math.min(100, (hrv / hrvAvg) * 100) : 50;
  const rhrRatio = rhr > 0 ? Math.max(0, Math.min(100, 100 - (rhr - 50) * 2)) : 50;
  const load = loadScore ?? 70;
  return Math.round(sleepScore * 0.4 + hrvRatio * 0.3 + load * 0.2 + rhrRatio * 0.1);
}

// Polar's real /v3/users/continuous-heart-rate response is a bare array of
// day-objects, not { heart_rates: [...] } — support both.
export function getHeartRateDays(data: HeartRateData | null): HeartRateDay[] {
  if (!data) return [];
  return Array.isArray(data) ? data : data.heart_rates ?? [];
}

export function getHeartRateSamples(day: HeartRateDay | undefined): HeartRateSample[] {
  return day?.samples ?? day?.heart_rate_samples ?? day?.heart_rates?.[0]?.heart_rate_samples ?? [];
}

export function getHRSampleValue(s: HeartRateSample): number {
  return s.heart_rate ?? s["heart-rate"] ?? s.heartRate ?? s.value ?? 0;
}

// A sample's real time field (sample_time) is time-only ("14:23:00") and
// needs the containing day's date to become a parseable datetime.
export function getHRSampleDate(day: HeartRateDay | undefined, s: HeartRateSample): Date {
  if (s.datetime) return new Date(s.datetime);
  if (s.time) return new Date(s.time);
  if (s.sample_time && day?.date) return new Date(`${day.date}T${s.sample_time}`);
  return new Date(NaN);
}

// Polar's real /v3/users/activities/samples response is a bare array of
// day-objects, not { activities: [...] } — support both.
export function getActivitySamplesDays(data: ActivitySamplesData | null): ActivitySamples[] {
  if (!data) return [];
  return Array.isArray(data) ? data : data.activities ?? [];
}

export { getDays, avg };
