import { SAMPLE, avgSpeedKmh, paceSec, usesPace, type Workout, type WorkoutDetail } from "@/lib/workouts";

/**
 * How a session compares with your own history, as facts with numbers.
 * Nothing is generated here: the AI route and the plain-text fallback both
 * word these facts, and neither may add numbers of its own.
 */

export type Tone = "good" | "bad" | "neutral";

export type Fact =
  | { key: "further" | "shorter"; pct: number; tone: Tone }
  | { key: "longer" | "briefer"; pct: number; tone: Tone }
  | { key: "quicker" | "slower"; secPerUnit: number; unit: "km" | "100m"; tone: Tone }
  | { key: "fasterSpeed" | "slowerSpeed"; pct: number; tone: Tone }
  | { key: "hrLower" | "hrHigher"; bpm: number; tone: Tone }
  | { key: "efficient" | "lessEfficient"; pct: number; tone: Tone }
  | { key: "harder" | "easier"; pct: number; tone: Tone }
  | { key: "longestIn" | "fastestIn"; days: number; tone: Tone }
  | { key: "negativeSplit"; pct: number; tone: Tone }
  | { key: "fadedLate"; pct: number; tone: Tone }
  | { key: "drift"; pct: number; tone: Tone }
  | { key: "zoneMix"; zone: number; pct: number; easyPct: number; tone: Tone };

export interface Analysis {
  /** Sessions of the same sport the comparison uses. */
  peerCount: number;
  facts: Fact[];
}

const WINDOW_DAYS = 90;
const MAX_PEERS = 20;
const MIN_PEERS = 3;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const pct = (v: number, base: number) => (base ? Math.round(((v - base) / base) * 100) : 0);

/** Earlier sessions of the same sport family, within the window, newest first. */
export function peersOf(w: Workout, all: Workout[]): Workout[] {
  const cutoff = new Date(w.startTime);
  cutoff.setDate(cutoff.getDate() - WINDOW_DAYS);
  const from = cutoff.toISOString().slice(0, 19);
  return all
    .filter((p) => p.family === w.family && p.id !== w.id && p.startTime < w.startTime && p.startTime >= from)
    .slice(0, MAX_PEERS);
}

export function compareWithHistory(w: Workout, all: Workout[]): Analysis {
  const peers = peersOf(w, all);
  const facts: Fact[] = [];
  if (peers.length < MIN_PEERS) return { peerCount: peers.length, facts };

  const vals = (f: (p: Workout) => number | null) => peers.map(f).filter((v): v is number => v != null);

  // Distance
  const dists = vals((p) => p.distanceM);
  if (w.distanceM && dists.length >= MIN_PEERS) {
    const d = pct(w.distanceM, median(dists));
    if (Math.abs(d) >= 5) facts.push({ key: d > 0 ? "further" : "shorter", pct: Math.abs(d), tone: "neutral" });
    if (w.distanceM > Math.max(...dists)) facts.push({ key: "longestIn", days: WINDOW_DAYS, tone: "good" });
  }

  // Duration (only when there's no distance to speak for the effort)
  const durs = vals((p) => p.durationSec || null);
  if (!w.distanceM && w.durationSec && durs.length >= MIN_PEERS) {
    const d = pct(w.durationSec, median(durs));
    if (Math.abs(d) >= 5) facts.push({ key: d > 0 ? "longer" : "briefer", pct: Math.abs(d), tone: "neutral" });
  }

  // Pace or speed
  if (usesPace(w.family)) {
    const paces = vals((p) => paceSec(p));
    const mine = paceSec(w);
    if (mine && paces.length >= MIN_PEERS) {
      const diff = Math.round(median(paces) - mine);
      const unit = w.family === "swim" ? "100m" : "km";
      if (Math.abs(diff) >= 3) facts.push({ key: diff > 0 ? "quicker" : "slower", secPerUnit: Math.abs(diff), unit, tone: diff > 0 ? "good" : "neutral" });
      if (mine < Math.min(...paces)) facts.push({ key: "fastestIn", days: WINDOW_DAYS, tone: "good" });
    }
  } else if (w.family === "ride") {
    const speeds = vals((p) => avgSpeedKmh(p));
    const mine = avgSpeedKmh(w);
    if (mine && speeds.length >= MIN_PEERS) {
      const d = pct(mine, median(speeds));
      if (Math.abs(d) >= 3) facts.push({ key: d > 0 ? "fasterSpeed" : "slowerSpeed", pct: Math.abs(d), tone: d > 0 ? "good" : "neutral" });
      if (mine > Math.max(...speeds)) facts.push({ key: "fastestIn", days: WINDOW_DAYS, tone: "good" });
    }
  }

  // Heart rate, and efficiency: speed per heartbeat. Going quicker at the
  // same or lower heart rate is the clearest sign of improving fitness.
  const hrs = vals((p) => p.hrAvg);
  if (w.hrAvg && hrs.length >= MIN_PEERS) {
    const diff = Math.round(w.hrAvg - median(hrs));
    if (Math.abs(diff) >= 3) facts.push({ key: diff < 0 ? "hrLower" : "hrHigher", bpm: Math.abs(diff), tone: "neutral" });
    const mySpeed = avgSpeedKmh(w);
    const effs = vals((p) => (p.hrAvg && avgSpeedKmh(p) ? avgSpeedKmh(p)! / p.hrAvg : null));
    if (mySpeed && effs.length >= MIN_PEERS) {
      const e = pct(mySpeed / w.hrAvg, median(effs));
      if (Math.abs(e) >= 3) facts.push({ key: e > 0 ? "efficient" : "lessEfficient", pct: Math.abs(e), tone: e > 0 ? "good" : "bad" });
    }
  }

  // Training load
  const loads = vals((p) => p.trainingLoad);
  if (w.trainingLoad && loads.length >= MIN_PEERS) {
    const d = pct(w.trainingLoad, median(loads));
    if (Math.abs(d) >= 10) facts.push({ key: d > 0 ? "harder" : "easier", pct: Math.abs(d), tone: "neutral" });
  }

  return { peerCount: peers.length, facts };
}

/** The single most telling fact, for one-line badges in lists. */
export function headlineFact(a: Analysis): Fact | null {
  const order: Fact["key"][] = ["longestIn", "fastestIn", "efficient", "quicker", "fasterSpeed", "further", "harder", "longer", "slower", "slowerSpeed", "lessEfficient", "shorter", "easier", "briefer"];
  for (const k of order) {
    const f = a.facts.find((x) => x.key === k);
    if (f) return f;
  }
  return null;
}

// ── From the samples ──────────────────────────────────────────────────────

function series(d: WorkoutDetail, type: number) {
  return d.samples.find((s) => s.type === type);
}

export interface Split {
  index: number;
  /** Split length in metres (the last one may be partial). */
  metres: number;
  seconds: number;
  hrAvg: number | null;
}

/** Per-km splits (5 km for rides) from the distance and heart-rate samples. */
export function computeSplits(d: WorkoutDetail): Split[] {
  const dist = series(d, SAMPLE.DISTANCE);
  if (!dist || !d.distanceM) return [];
  const hr = series(d, SAMPLE.HR);
  const step = d.family === "ride" ? 5000 : 1000;
  const splits: Split[] = [];
  let startIdx = 0;
  let next = step;
  const flush = (endIdx: number, metres: number) => {
    const hrs = hr ? hr.data.slice(Math.floor((startIdx * dist.rate) / hr.rate), Math.floor((endIdx * dist.rate) / hr.rate) + 1).filter((v): v is number => v != null && v > 0) : [];
    splits.push({
      index: splits.length + 1,
      metres,
      seconds: (endIdx - startIdx) * dist.rate,
      hrAvg: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
    });
    startIdx = endIdx;
  };
  dist.data.forEach((v, i) => {
    if (v != null && v >= next) {
      flush(i, step);
      next += step;
    }
  });
  const last = dist.data[dist.data.length - 1] ?? 0;
  const remainder = last - (next - step);
  if (remainder >= step * 0.2) flush(dist.data.length - 1, Math.round(remainder));
  return splits;
}

/** Facts read from inside the session: pacing, heart-rate drift, zones. */
export function sessionFacts(d: WorkoutDetail, splits: Split[]): Fact[] {
  const facts: Fact[] = [];

  // Pacing: second half vs first half, from whole splits only.
  const whole = splits.filter((s) => s.metres >= (d.family === "ride" ? 5000 : 1000));
  if (whole.length >= 4) {
    const half = Math.floor(whole.length / 2);
    const first = whole.slice(0, half).reduce((a, s) => a + s.seconds, 0) / half;
    const second = whole.slice(-half).reduce((a, s) => a + s.seconds, 0) / half;
    const p = Math.round(((first - second) / first) * 100);
    if (p >= 2) facts.push({ key: "negativeSplit", pct: p, tone: "good" });
    else if (p <= -4) facts.push({ key: "fadedLate", pct: -p, tone: "neutral" });
  }

  // Aerobic decoupling: how much heart rate rose relative to speed between
  // halves. Under ~5% is the usual sign of good endurance for the effort.
  const hr = series(d, SAMPLE.HR);
  const sp = series(d, SAMPLE.SPEED);
  if (hr && sp && d.durationSec >= 20 * 60) {
    const ratio = (from: number, to: number) => {
      const h = hr.data.slice(Math.floor(from * hr.data.length), Math.floor(to * hr.data.length)).filter((v): v is number => v != null && v > 0);
      const s = sp.data.slice(Math.floor(from * sp.data.length), Math.floor(to * sp.data.length)).filter((v): v is number => v != null && v > 0);
      if (!h.length || !s.length) return null;
      return s.reduce((a, b) => a + b, 0) / s.length / (h.reduce((a, b) => a + b, 0) / h.length);
    };
    // Skip the warm-up so it doesn't read as drift.
    const a = ratio(0.1, 0.55);
    const b = ratio(0.55, 1);
    if (a && b) facts.push({ key: "drift", pct: Math.max(0, Math.round(((a - b) / a) * 100)), tone: (a - b) / a < 0.05 ? "good" : "neutral" });
  }

  // Zones
  const total = d.zones.reduce((a, z) => a + z.seconds, 0);
  if (total > 0) {
    const top = d.zones.reduce((a, z) => (z.seconds > a.seconds ? z : a));
    const easy = d.zones.filter((z) => z.index <= 2).reduce((a, z) => a + z.seconds, 0);
    facts.push({ key: "zoneMix", zone: top.index, pct: Math.round((top.seconds / total) * 100), easyPct: Math.round((easy / total) * 100), tone: "neutral" });
  }

  return facts;
}
