export interface SleepNight {
  date?: string;
  sleep_start_time?: string;
  start_time?: string;
  "sleep-start-time"?: string;
  sleep_end_time?: string;
  end_time?: string;
  "sleep-end-time"?: string;
  sleep_time_total?: number;
  "sleep-time-total"?: number;
  total_sleep_time?: number;
  sleep_duration?: number;
  sleep_score?: number;
  score?: number;
  sleep_rating?: number;
  continuity_index?: number;
  continuity?: number;
  sleep_cycles?: number;
  sleep_efficiency?: number;
  deep_sleep?: number;
  light_sleep?: number;
  rem_sleep?: number;
  unrecognized_sleep_stage?: number;
  awake?: number;
}

export interface SleepData {
  nights?: SleepNight[];
}

export interface RechargeNight {
  date?: string;
  // Real Polar /v3/users/nightly-recharge field names.
  heart_rate_avg?: number;
  heart_rate_variability_avg?: number;
  nightly_recharge_status?: number; // 1 (very poor) – 6 (very good)
  ans_charge_status?: number; // 1 (much below usual) – 5 (much above usual)
  breathing_rate_avg?: number;
  // Aliases kept for demo data / other API shapes.
  heart_rate_variability?: number;
  hrv?: number;
  "heart-rate-variability"?: number;
  ans_charge?: number;
  ans?: number;
  "ans-charge"?: number;
  nightly_recharge_score?: number;
  recharge_score?: number;
  "nightly-recharge-score"?: number;
  breathing_rate?: number;
  breathing?: number;
  "breathing-rate"?: number;
  average_hrv?: number;
  resting_heart_rate?: number;
  rhr?: number;
  "resting-heart-rate"?: number;
}

export interface RechargeData {
  recharges?: RechargeNight[];
  nightly_recharges?: RechargeNight[];
}

export interface ActivityDay {
  date?: string;
  start_time?: string;
  steps?: number;
  active_calories?: number;
  calories?: number;
  active_minutes?: number;
  active_time?: number;
  active_steps?: number;
  distance?: number;
  duration?: number;
  // Polar's real /v3/users/activities response: an ISO-8601 duration
  // string ("PT8H58M"), not a plain number of minutes.
  active_duration?: string;
}

export interface ActivitySamples {
  date?: string;
  // Polar's real field is total_steps, not a bare number; samples' real
  // fields are steps + timestamp (an ISO-ish "2025-08-14T00:02" string).
  steps?: { interval_ms?: number; total_steps?: number; samples?: { timestamp?: string; time?: string; steps?: number }[] };
}

// Demo data and older shapes wrap the list as { activities: [...] }; Polar's
// real /v3/users/activities response is a bare array of ActivityDay.
export type ActivityData = { activities?: ActivityDay[] } | ActivityDay[];

// Polar's real /v3/users/activities/samples response is a bare array of
// ActivitySamples day-objects, not { activities: [...] }.
export type ActivitySamplesData = { activities?: ActivitySamples[] } | ActivitySamples[];

export interface HeartRateSample {
  datetime?: string;
  time?: string;
  // Polar's real per-sample field: a time-only string ("14:23:00") that
  // needs the containing day's date prefixed to become a full datetime.
  sample_time?: string;
  "heart-rate"?: number;
  heartRate?: number;
  value?: number;
  // Polar's real per-sample heart rate field name.
  heart_rate?: number;
}

export interface HeartRateDay {
  date?: string;
  samples?: HeartRateSample[];
  heart_rate_samples?: HeartRateSample[];
  heart_rates?: { heart_rate_samples?: HeartRateSample[] }[];
}

// Polar's real /v3/users/continuous-heart-rate response is a bare array of
// HeartRateDay (each { date, heart_rate_samples }), not { heart_rates: [...] }.
export type HeartRateData = { heart_rates?: HeartRateDay[] } | HeartRateDay[];

export interface CardioLoadDay {
  date?: string;
  cardio_load_status?: string;
  cardio_load_ratio?: number;
  cardio_load?: number;
  strain?: number;
  tolerance?: number;
}

// Polar's real /v3/users/cardio-load response is a bare array of daily
// entries (like activities/exercises), not a single summary object.
export type CardioLoadData = CardioLoadDay[];

export interface ExerciseData {
  id?: string;
  start_time?: string;
  duration?: number;
  sport?: string;
  distance?: number;
  calories?: number;
}
