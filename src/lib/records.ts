import type { Workout, SportFamily } from "@/lib/workouts";
import { EFFORT_DISTANCES, type SessionSummary } from "@/lib/session-summary";

/**
 * Personal records from best efforts, and repeated routes from route
 * fingerprints. Both come from the per-session summaries, so they cover
 * every session polar.is has detail for.
 */

export interface Effort {
  workout: Workout;
  sec: number;
}

/** Every effort at each distance for a sport, fastest first. */
export function effortsByDistance(family: SportFamily, workouts: Workout[], summaries: Record<string, SessionSummary>) {
  const out: Record<string, Effort[]> = {};
  for (const dist of EFFORT_DISTANCES[family] ?? []) {
    out[dist] = workouts
      .filter((w) => w.family === family && w.detailId && summaries[w.detailId]?.efforts[dist])
      .map((w) => ({ workout: w, sec: summaries[w.detailId!].efforts[dist] }))
      .sort((a, b) => a.sec - b.sec);
  }
  return out;
}

export interface PrBadge {
  metres: number;
  /** 1 = a personal record at the time it was set; 2-3 = second/third best so far. */
  rank: 1 | 2 | 3;
  /** This effort's time, and the best before it (what a PR beat). */
  sec: number;
  prevBestSec: number;
  /** Your most recent effort at this distance before this one. */
  lastSec: number;
  lastDate: string;
}

/**
 * Ranks each session's efforts against everything before it, the way
 * Strava does: a PR is the best you'd ever done at the time, so it stays a
 * PR on that session even after you beat it later.
 */
export function prBadges(workouts: Workout[], summaries: Record<string, SessionSummary>): Map<string, PrBadge[]> {
  const badges = new Map<string, PrBadge[]>();
  const oldestFirst = [...workouts].reverse();
  const seen = new Map<string, number[]>(); // family:metres -> times so far, sorted
  const last = new Map<string, { sec: number; date: string }>(); // family:metres -> latest effort
  for (const w of oldestFirst) {
    const s = w.detailId ? summaries[w.detailId] : undefined;
    if (!s) continue;
    for (const [m, sec] of Object.entries(s.efforts)) {
      const key = `${w.family}:${m}`;
      const prior = seen.get(key) ?? [];
      // Your first ever effort at a distance isn't much of a record.
      if (prior.length >= 1) {
        const rank = prior.filter((t) => t < sec).length + 1;
        if (rank <= 3) {
          const list = badges.get(w.id) ?? [];
          const l = last.get(key)!;
          list.push({ metres: Number(m), rank: rank as 1 | 2 | 3, sec, prevBestSec: prior[0], lastSec: l.sec, lastDate: l.date });
          badges.set(w.id, list);
        }
      }
      prior.push(sec);
      last.set(key, { sec, date: w.startTime });
      prior.sort((a, b) => a - b);
      seen.set(key, prior);
    }
  }
  // Longest distance first: a 10 km PR says more than a 1 km one.
  for (const list of badges.values()) list.sort((a, b) => a.rank - b.rank || b.metres - a.metres);
  return badges;
}

// ── Usual routes ────────────────────────────────────────────────────────

export interface RouteGroup {
  id: string;
  family: SportFamily;
  /** Typical distance in metres. */
  distM: number;
  /** Newest first. */
  sessions: Workout[];
}

function metresBetween(a: [number, number], b: [number, number]) {
  const k = Math.cos((a[0] * Math.PI) / 180);
  const dy = (a[0] - b[0]) * 111320;
  const dx = (a[1] - b[1]) * 111320 * k;
  return Math.hypot(dx, dy);
}

/**
 * Groups sessions that start and finish in the same places (within ~250 m,
 * after privacy trimming) with a similar distance (within 8%). Only routes
 * done at least three times count as a "usual" route.
 */
export function routeGroups(workouts: Workout[], summaries: Record<string, SessionSummary>): RouteGroup[] {
  const groups: { family: SportFamily; start: [number, number]; end: [number, number]; distM: number; sessions: Workout[] }[] = [];
  for (const w of workouts) {
    const s = w.detailId ? summaries[w.detailId] : undefined;
    if (!s?.start || !s.end || !s.distM) continue;
    const g = groups.find(
      (g) =>
        g.family === w.family &&
        metresBetween(g.start, s.start!) < 250 &&
        metresBetween(g.end, s.end!) < 250 &&
        Math.abs(g.distM - s.distM!) / g.distM < 0.08
    );
    if (g) g.sessions.push(w);
    else groups.push({ family: w.family, start: s.start, end: s.end, distM: s.distM, sessions: [w] });
  }
  return groups
    .filter((g) => g.sessions.length >= 3)
    .map((g) => ({
      id: g.sessions[g.sessions.length - 1].id,
      family: g.family,
      distM: Math.round(g.sessions.reduce((a, w) => a + (w.distanceM ?? 0), 0) / g.sessions.length),
      sessions: g.sessions,
    }))
    .sort((a, b) => b.sessions.length - a.sessions.length);
}

export function routeGroupOf(workoutId: string, groups: RouteGroup[]): RouteGroup | undefined {
  return groups.find((g) => g.sessions.some((w) => w.id === workoutId));
}
