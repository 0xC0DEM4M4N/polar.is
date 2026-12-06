/**
 * Polar training sessions ("exercises" in AccessLink), normalised.
 *
 * Polar has served exercises in two shapes over time and this app may hold
 * both in its cache:
 *  - the deprecated transaction API: numeric `id`, hyphenated keys
 *    ("start-time", "heart-rate", "training-load")
 *  - GET /v3/exercises[/{id}]: hashed string `id`, underscored keys
 *    ("start_time", "heart_rate", "training_load")
 * Durations are ISO 8601 ("PT1H2M3.5S") in both. Everything else in the
 * app works with the Workout shape below and never reads raw keys.
 */

export type SportFamily = "run" | "ride" | "swim" | "walk" | "strength" | "other";

export interface Workout {
  id: string;
  /** Only hashed ids work with GET /v3/exercises/{id} (samples, zones, route). */
  detailId: string | null;
  startTime: string; // local time, no offset: "2026-12-03T07:12:00"
  durationSec: number;
  distanceM: number | null;
  calories: number | null;
  hrAvg: number | null;
  hrMax: number | null;
  trainingLoad: number | null;
  runningIndex: number | null;
  sport: string; // "RUNNING"
  detailedSport: string | null; // "TRAIL_RUNNING"
  family: SportFamily;
  hasRoute: boolean;
  device: string | null;
}

export interface WorkoutSamples {
  /** Polar sample-type code: 0 HR (bpm), 1 speed (km/h), 3 altitude (m), 10 distance (m)... */
  type: number;
  /** Seconds between values. */
  rate: number;
  data: (number | null)[];
}

export interface WorkoutZone {
  index: number;
  lower: number;
  upper: number;
  seconds: number;
}

export interface RoutePoint {
  lat: number;
  lon: number;
  /** Seconds from the start, used to line the point up with the samples. */
  t: number | null;
}

export interface WorkoutDetail extends Workout {
  samples: WorkoutSamples[];
  zones: WorkoutZone[];
  route: RoutePoint[];
  /** Metres hidden at each end of the route for privacy (null if untrimmed). */
  privacyTrimM: number | null;
}

export const SAMPLE = { HR: 0, SPEED: 1, CADENCE: 2, ALTITUDE: 3, POWER: 4, RUN_CADENCE: 8, DISTANCE: 10 } as const;

type Raw = Record<string, unknown>;

function pick(raw: Raw, ...keys: string[]): unknown {
  for (const k of keys) if (raw[k] !== undefined && raw[k] !== null) return raw[k];
  return undefined;
}

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

/** "PT1H2M3.5S" → 3723.5. Also accepts plain seconds. */
export function parseIsoDurationSec(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v !== "string") return 0;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(v);
  if (!m) return 0;
  return Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
}

export function sportFamily(sport: string, detailed?: string | null): SportFamily {
  const s = `${sport} ${detailed ?? ""}`.toUpperCase();
  if (/SWIM/.test(s)) return "swim";
  if (/RUN|JOG|TREADMILL|ORIENTEERING/.test(s)) return "run";
  if (/CYCL|BIK|RIDE|SPINNING/.test(s)) return "ride";
  if (/WALK|HIK|TREK|NORDIC_WALK/.test(s)) return "walk";
  if (/STRENGTH|GYM|WEIGHT|CROSSFIT|CORE|CIRCUIT|HIIT|FUNCTIONAL/.test(s)) return "strength";
  return "other";
}

/** "TRAIL_RUNNING" → "Trail running" (Polar only sends English enum names). */
export function sportLabel(w: Pick<Workout, "sport" | "detailedSport">): string {
  const raw = (w.detailedSport && w.detailedSport !== w.sport ? w.detailedSport : w.sport) || "OTHER";
  const s = raw.replace(/_/g, " ").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function normalizeWorkout(raw: Raw): Workout | null {
  const startTime = String(pick(raw, "start_time", "start-time", "startTime") ?? "");
  if (!startTime) return null;
  const hr = (pick(raw, "heart_rate", "heart-rate") ?? {}) as Raw;
  const sport = String(pick(raw, "sport") ?? "OTHER");
  const detailed = (pick(raw, "detailed_sport_info", "detailed-sport-info") as string | undefined) ?? null;
  const id = String(pick(raw, "id") ?? startTime);
  const distance = num(pick(raw, "distance"));
  return {
    id,
    // Numeric ids come from the transaction API and can't be used with the
    // hashed-id detail endpoint.
    detailId: typeof raw.id === "string" && !/^\d+$/.test(raw.id) ? raw.id : null,
    startTime: startTime.replace(/Z$/, ""),
    durationSec: parseIsoDurationSec(pick(raw, "duration")),
    distanceM: distance && distance > 0 ? distance : null,
    calories: num(pick(raw, "calories")),
    hrAvg: num(hr.average),
    hrMax: num(hr.maximum),
    trainingLoad: num(pick(raw, "training_load", "training-load")),
    runningIndex: num(pick(raw, "running-index", "running_index")),
    sport,
    detailedSport: detailed,
    family: sportFamily(sport, detailed),
    hasRoute: Boolean(pick(raw, "has_route", "has-route")),
    device: (pick(raw, "device") as string | undefined) ?? null,
  };
}

/** Newest first, de-duplicated by start time (the same session can arrive from both APIs). */
export function normalizeWorkouts(raws: unknown): Workout[] {
  if (!Array.isArray(raws)) return [];
  const byStart = new Map<string, Workout>();
  for (const r of raws) {
    const w = r && typeof r === "object" ? normalizeWorkout(r as Raw) : null;
    if (!w) continue;
    const prev = byStart.get(w.startTime);
    // Prefer the version whose id unlocks the detail endpoint.
    if (!prev || (!prev.detailId && w.detailId)) byStart.set(w.startTime, w);
  }
  return [...byStart.values()].sort((a, b) => b.startTime.localeCompare(a.startTime));
}

export function normalizeWorkoutDetail(raw: Raw): WorkoutDetail | null {
  const base = normalizeWorkout(raw);
  if (!base) return null;
  const samples = ((pick(raw, "samples") as Raw[] | undefined) ?? []).map((s) => ({
    type: Number(pick(s, "sample-type", "sample_type") ?? -1),
    rate: Number(pick(s, "recording-rate", "recording_rate") ?? 1) || 1,
    data: String(pick(s, "data") ?? "")
      .split(",")
      .map((v) => (v === "" || v === "NULL" || v === "null" ? null : Number(v))),
  }));
  const zones = ((pick(raw, "heart_rate_zones", "heart-rate-zones") as Raw[] | undefined) ?? []).map((z) => ({
    index: Number(z.index ?? 0),
    lower: Number(pick(z, "lower-limit", "lower_limit") ?? 0),
    upper: Number(pick(z, "upper-limit", "upper_limit") ?? 0),
    seconds: parseIsoDurationSec(pick(z, "in-zone", "in_zone")),
  }));
  const route = ((pick(raw, "route") as Raw[] | undefined) ?? [])
    .map((p) => ({ lat: Number(p.latitude), lon: Number(p.longitude), t: p.time != null ? parseIsoDurationSec(p.time) : null }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const trim = raw.route_privacy_trim_m;
  return { ...base, samples, zones, route, privacyTrimM: typeof trim === "number" ? trim : null };
}

/** km/h from distance and time, or null. */
export function avgSpeedKmh(w: Pick<Workout, "distanceM" | "durationSec">): number | null {
  return w.distanceM && w.durationSec ? w.distanceM / 1000 / (w.durationSec / 3600) : null;
}

/** Seconds per km (runs, walks) or per 100 m (swims). */
export function paceSec(w: Pick<Workout, "distanceM" | "durationSec" | "family">): number | null {
  if (!w.distanceM || !w.durationSec) return null;
  return w.family === "swim" ? w.durationSec / (w.distanceM / 100) : w.durationSec / (w.distanceM / 1000);
}

/** Runs, walks and swims read as pace; rides as speed; the rest have neither. */
export function usesPace(family: SportFamily) {
  return family === "run" || family === "walk" || family === "swim";
}

export function fmtDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtPace(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtDistance(m: number, family: SportFamily): string {
  return family === "swim" ? `${Math.round(m).toLocaleString()} m` : `${(m / 1000).toFixed(m >= 10000 ? 1 : 2)} km`;
}

export function paceUnit(family: SportFamily) {
  return family === "swim" ? "/100 m" : "/km";
}
