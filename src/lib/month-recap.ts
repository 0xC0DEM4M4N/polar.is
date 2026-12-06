import type { Workout, SportFamily } from "@/lib/workouts";
import type { PrBadge } from "@/lib/records";
import { weekStart } from "@/lib/fitness";

/** One month of training as numbers. The recap page and the AI both read this. */
export interface MonthFacts {
  month: string; // "2026-11"
  sessions: number;
  distanceKm: number;
  hours: number;
  load: number;
  prev: { sessions: number; distanceKm: number; hours: number } | null;
  biggestWeek: { start: string; distanceKm: number; hours: number } | null;
  longest: { id: string; sport: string; distanceKm: number | null; minutes: number } | null;
  prs: { metres: number; family: SportFamily }[];
  /** Most consecutive days with at least one session. */
  streakDays: number;
  mix: { family: SportFamily; sessions: number; hours: number; distanceKm: number }[];
}

function totals(ws: Workout[]) {
  return {
    sessions: ws.length,
    distanceKm: Math.round(ws.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 100) / 10,
    hours: Math.round(ws.reduce((a, w) => a + w.durationSec, 0) / 360) / 10,
  };
}

export function monthsWithSessions(workouts: Workout[]): string[] {
  return [...new Set(workouts.map((w) => w.startTime.slice(0, 7)))].sort().reverse();
}

export function monthFacts(month: string, workouts: Workout[], badges: Map<string, PrBadge[]>, label: (w: Workout) => string): MonthFacts {
  const inMonth = workouts.filter((w) => w.startTime.startsWith(month));
  const prevKey = (() => {
    const d = new Date(month + "-15T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();
  const prevWs = workouts.filter((w) => w.startTime.startsWith(prevKey));

  const weeks = new Map<string, Workout[]>();
  for (const w of inMonth) {
    const k = weekStart(w.startTime);
    weeks.set(k, [...(weeks.get(k) ?? []), w]);
  }
  let biggestWeek: MonthFacts["biggestWeek"] = null;
  for (const [start, ws] of weeks) {
    const t = totals(ws);
    if (!biggestWeek || t.hours > biggestWeek.hours) biggestWeek = { start, distanceKm: t.distanceKm, hours: t.hours };
  }

  const longestW = [...inMonth].sort((a, b) => b.durationSec - a.durationSec)[0];
  const days = [...new Set(inMonth.map((w) => w.startTime.slice(0, 10)))].sort();
  let streak = 0;
  let run = 0;
  days.forEach((d, i) => {
    const prev = days[i - 1];
    run = prev && (new Date(d).getTime() - new Date(prev).getTime()) / 86400000 === 1 ? run + 1 : 1;
    streak = Math.max(streak, run);
  });

  const mix = new Map<SportFamily, { sessions: number; sec: number; m: number }>();
  inMonth.forEach((w) => {
    const e = mix.get(w.family) ?? { sessions: 0, sec: 0, m: 0 };
    mix.set(w.family, { sessions: e.sessions + 1, sec: e.sec + w.durationSec, m: e.m + (w.distanceM ?? 0) });
  });

  return {
    month,
    ...totals(inMonth),
    load: Math.round(inMonth.reduce((a, w) => a + (w.trainingLoad ?? 0), 0)),
    prev: prevWs.length ? totals(prevWs) : null,
    biggestWeek,
    longest: longestW
      ? { id: longestW.id, sport: label(longestW), distanceKm: longestW.distanceM ? Math.round(longestW.distanceM / 100) / 10 : null, minutes: Math.round(longestW.durationSec / 60) }
      : null,
    prs: inMonth.flatMap((w) => (badges.get(w.id) ?? []).filter((b) => b.rank === 1).map((b) => ({ metres: b.metres, family: w.family }))),
    streakDays: streak,
    mix: [...mix.entries()]
      .map(([family, e]) => ({ family, sessions: e.sessions, hours: Math.round(e.sec / 360) / 10, distanceKm: Math.round(e.m / 100) / 10 }))
      .sort((a, b) => b.hours - a.hours),
  };
}
