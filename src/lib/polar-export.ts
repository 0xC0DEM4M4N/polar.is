import type { NightHistory } from "@/lib/night-history";
import { applyRoutePrivacy } from "@/lib/route-privacy";
import { summarizeDetail, type SessionSummary } from "@/lib/session-summary";
import { simplifyRoute, type RouteLine } from "@/lib/route-overview";
import { normalizeWorkout, normalizeWorkoutDetail, SAMPLE, type Workout } from "@/lib/workouts";

/**
 * Reads the JSON files in Polar's account data export
 * (account.polar.com → Download your data). Polar doesn't document the
 * format, so this is deliberately forgiving: it looks for the shapes it
 * knows and reports anything it couldn't use rather than guessing.
 */

type Raw = Record<string, unknown>;

export interface ImportedSession {
  w: Workout;
  s: SessionSummary | null;
  r: RouteLine | null;
}

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : null);
const durSec = (v: unknown): number => {
  if (typeof v === "number") return v > 100000 ? v / 1000 : v; // ms or s
  if (typeof v !== "string") return 0;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/.exec(v);
  return m ? Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0) : 0;
};
const sportName = (v: unknown): string => {
  if (typeof v === "string") return v.toUpperCase();
  if (v && typeof v === "object") {
    const o = v as Raw;
    return String(o.name ?? o.translation ?? o.id ?? "OTHER").toUpperCase().replace(/\s+/g, "_");
  }
  return "OTHER";
};

// Polar's numeric sport ids in the export. Worked out from your sessions'
// speeds and distances plus Polar's sport list; anything unknown shows as "Other".
const SPORT_IDS: Record<string, string> = {
  "1": "RUNNING", "2": "CYCLING", "3": "WALKING", "5": "MOUNTAIN_BIKING", "7": "DOWNHILL_SKIING",
  "11": "HIKING", "12": "TENNIS", "13": "SQUASH", "15": "STRENGTH_TRAINING", "16": "OTHER_OUTDOOR",
  "17": "TREADMILL_RUNNING", "19": "ROAD_RUNNING", "20": "CIRCUIT_TRAINING", "23": "SWIMMING", "27": "TRAIL_RUNNING",
  "33": "YOGA", "38": "ROAD_BIKING", "57": "FUNCTIONAL_TRAINING", "65": "PILATES", "66": "STRETCHING",
  "68": "TRIATHLON", "83": "OTHER_INDOOR", "103": "POOL_SWIMMING", "117": "INDOOR_RUNNING", "118": "INDOOR_CYCLING",
};
const EXPORT_SAMPLE: Record<string, number> = { HEART_RATE: SAMPLE.HR, SPEED: SAMPLE.SPEED, DISTANCE: SAMPLE.DISTANCE, ALTITUDE: SAMPLE.ALTITUDE, CADENCE: SAMPLE.CADENCE };

/** One training-session file (account.polar.com export) → its exercises as sessions. */
export function sessionsFromExport(json: unknown): ImportedSession[] {
  const root = json as Raw;
  if (!root || typeof root !== "object") return [];
  const exercises = (Array.isArray(root.exercises) && root.exercises.length ? root.exercises : [root]) as Raw[];
  const out: ImportedSession[] = [];
  for (const ex of exercises) {
    // Local wall-clock time, as Polar's API gives it (no offset).
    const local = String(ex.startTime ?? root.startTime ?? ex.start_time ?? "").slice(0, 19);
    const start = Date.parse(local + "Z");
    if (!Number.isFinite(start)) continue;
    const duration = (num(ex.durationMillis ?? root.durationMillis) ?? 0) / 1000 || durSec(ex.duration ?? root.duration);
    if (!duration) continue;
    const stats = ((ex.statistics as Raw | undefined)?.statistics as Raw[] | undefined) ?? [];
    const hrStat = stats.find((x) => String(x.type).includes("HEART_RATE"));
    const sportId = String((ex.sport as Raw | undefined)?.id ?? (root.sport as Raw | undefined)?.id ?? "");
    const sport = SPORT_IDS[sportId] ?? (sportId && /^\d+$/.test(sportId) ? "OTHER" : sportName(ex.sport ?? root.sport));
    const report = (ex.trainingLoadReport ?? root.trainingLoadReport) as Raw | undefined;
    const id = `imp:${local}`;
    const routeRaw = (((ex.routes as Raw | undefined)?.route as Raw | undefined)?.wayPoints as Raw[] | undefined) ?? [];
    const apiRaw: Raw = {
      id,
      start_time: local,
      duration: `PT${Math.round(duration)}S`,
      distance: num(ex.distanceMeters ?? root.distanceMeters),
      calories: num(ex.calories ?? root.calories),
      heart_rate: { average: num(root.hrAvg) ?? num(hrStat?.avg), maximum: num(root.hrMax) ?? num(hrStat?.max) },
      training_load: num(ex.trainingLoad ?? root.trainingLoad) ?? num(report?.cardioLoad),
      running_index: num(ex.runningIndex),
      sport,
      has_route: routeRaw.length > 1,
    };
    const samples = ((((ex.samples as Raw | undefined)?.samples) as Raw[] | undefined) ?? [])
      .filter((x) => EXPORT_SAMPLE[String(x.type)] != null && Array.isArray(x.values))
      .map((x) => ({
        sample_type: EXPORT_SAMPLE[String(x.type)],
        recording_rate: Math.max(1, Math.round((num(x.intervalMillis) ?? 1000) / 1000)),
        data: (x.values as unknown[]).map((v) => { const n = num(v); return n == null || Number.isNaN(n) ? "" : String(n); }).join(","),
      }));
    // Older sessions leave heart rate out of the totals: work it out from the samples.
    const hr = samples.find((x) => x.sample_type === SAMPLE.HR);
    const hrs = hr ? hr.data.split(",").filter(Boolean).map(Number).filter((v) => v > 30) : [];
    const hrTotals = apiRaw.heart_rate as { average: number | null; maximum: number | null };
    if (hrTotals.average == null && hrs.length) hrTotals.average = Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length);
    if (hrTotals.maximum == null && hrs.length) hrTotals.maximum = hrs.reduce((a, b) => (b > a ? b : a), 0);
    const w = normalizeWorkout(apiRaw);
    if (!w) continue;
    w.detailId = id; // summaries are keyed by this; the detail page knows imports have no samples

    const n = routeRaw.length;
    const route = routeRaw
      .map((p, i) => {
        const ms = num(p.elapsedMillis);
        // Without elapsed time, assume the points are spread evenly across the session.
        const t = ms != null ? ms / 1000 : n > 1 ? (i / (n - 1)) * duration : 0;
        return { latitude: num(p.latitude), longitude: num(p.longitude), time: `PT${Math.round(t)}S` };
      })
      .filter((p) => p.latitude != null && p.longitude != null && !(p.latitude === 0 && p.longitude === 0));
    const zoneSet = ((ex.zones as Raw[] | undefined) ?? []).find((z) => String(z.type).includes("HEART_RATE"));
    const zones = ((zoneSet?.zones as Raw[] | undefined) ?? []).map((z, i) => ({
      index: i + 1,
      lower_limit: num(z.lowerLimit),
      upper_limit: num(z.higherLimit),
      in_zone: `PT${Math.round((num(z.inZone) ?? 0) / 1000)}S`,
    }));

    let s: SessionSummary | null = null;
    let r: RouteLine | null = null;
    if (samples.length || route.length || zones.length) {
      const detail = normalizeWorkoutDetail(applyRoutePrivacy({ ...apiRaw, samples, route, heart_rate_zones: zones }));
      if (detail) {
        s = summarizeDetail(detail);
        r = simplifyRoute(detail);
      }
    }
    out.push({ w, s, r });
  }
  return out;
}

/**
 * Nights from the export's nightly_recovery_* (HRV as RMSSD, heartbeat and
 * breathing intervals) and sleep_result_* files, merged into the history.
 */
export function nightsFromExport(json: unknown, into: NightHistory): { history: NightHistory; found: number } {
  if (!Array.isArray(json)) return { history: into, found: 0 };
  const out = { ...into };
  let found = 0;
  for (const raw of json as Raw[]) {
    const night = typeof raw?.night === "string" ? raw.night.slice(0, 10) : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) continue;
    const cur = { ...out[night] };
    let used = false;
    const rmssd = num(raw.meanNightlyRecoveryRmssd);
    const rri = num(raw.meanNightlyRecoveryRri);
    const resp = num(raw.meanNightlyRecoveryRespirationInterval);
    if (rmssd && rmssd > 0) { cur.hrv = rmssd; used = true; }
    if (rri && rri > 0) { cur.rhr = Math.round(60000 / rri); used = true; }
    if (resp && resp > 0) { cur.br = Math.round((60000 / resp) * 10) / 10; used = true; }
    const ev = raw.evaluation as Raw | undefined;
    const hyp = (raw.sleepResult as Raw | undefined)?.hypnogram as Raw | undefined;
    const asleep = durSec(ev?.asleepDuration);
    if (asleep > 0) { cur.sleepH = Math.round((asleep / 3600) * 10) / 10; used = true; }
    const bed = /T(\d{2}):(\d{2})/.exec(String(hyp?.sleepStart ?? ""));
    if (bed) { cur.bed = `${bed[1]}:${bed[2]}`; used = true; }
    if (used) { out[night] = cur; found++; }
  }
  return { history: out, found };
}

/** Export files with nothing for polar.is (yet): skipped without being read. */
export function isSkippableExportFile(name: string): boolean {
  return /^(activity-|247ohr_|ppi_samples_|account-|calendar-items|favourite-targets|fitness-test|orthostatic|physical-test|planned-route|products-devices|profile-picture|sleep_score|sleep_wake|nightly_recovery_blob|sport_profiles|training-target)/.test(name);
}
