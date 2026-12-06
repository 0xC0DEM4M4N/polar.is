import type { NightHistory } from "@/lib/night-history";
import { sessionDay, sessionHour, type MindfulSession } from "@/lib/mindful";
import type { Workout } from "@/lib/workouts";

/**
 * What tends to come before your higher- and lower-HRV nights.
 *
 * Each night's HRV is compared with your own normal (the median of the
 * nights around it), so slow drifts don't masquerade as effects. Then, for
 * each condition, nights after it are compared with nights without it.
 * These are patterns in your data, not proof of cause.
 */

export const CONDITIONS = [
  "relaxDay",
  "eveningRelax",
  "restDay",
  "hardDay",
  "lateSession",
  "streak3",
  "longSleep",
  "shortSleep",
  "lateBed",
] as const;
export type Condition = (typeof CONDITIONS)[number];

export interface HrvNight {
  date: string;
  hrv: number;
  /** Your normal around this night (median of nights within ±30 days). */
  base: number;
  /** % above (+) or below (−) your normal. */
  deltaPct: number;
}

export type Strength = "clear" | "possible" | "none";

export interface Finding {
  id: Condition;
  /** Nights with / without the condition. */
  n: number;
  nOther: number;
  /** Mean % from normal with the condition minus without it. */
  diffPct: number;
  /** The same difference in ms, at your typical HRV. */
  diffMs: number;
  strength: Strength;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function shiftDay(date: string, by: number): string {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + by);
  return d.toISOString().slice(0, 10);
}

export function hrvNights(history: NightHistory): HrvNight[] {
  const all = Object.entries(history)
    .filter(([, n]) => n.hrv && n.hrv > 0)
    .map(([date, n]) => ({ date, hrv: n.hrv! }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const out: HrvNight[] = [];
  for (const night of all) {
    const t = new Date(night.date).getTime();
    const around = all.filter((o) => o !== night && Math.abs(new Date(o.date).getTime() - t) <= 30 * 86400000).map((o) => o.hrv);
    if (around.length < 7) continue;
    const base = median(around);
    out.push({ ...night, base, deltaPct: ((night.hrv - base) / base) * 100 });
  }
  return out;
}

/** Which conditions applied before each night (keyed by the morning's date). */
export function conditionsByNight(
  nights: HrvNight[],
  history: NightHistory,
  workouts: Workout[],
  mindful: MindfulSession[],
): Map<string, Set<Condition>> {
  const byDay = new Map<string, Workout[]>();
  for (const w of workouts) {
    const d = w.startTime.slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), w]);
  }
  const loads = [...byDay.values()].map((ws) => ws.reduce((a, w) => a + (w.trainingLoad ?? 0), 0)).filter((x) => x > 0).sort((a, b) => a - b);
  const hardCut = loads.length >= 8 ? loads[Math.floor(loads.length * 0.75)] : Infinity;

  const relaxMin = new Map<string, number>();
  const eveningRelax = new Set<string>();
  for (const s of mindful) {
    const d = sessionDay(s);
    relaxMin.set(d, (relaxMin.get(d) ?? 0) + s.sec / 60);
    const h = sessionHour(s);
    if (h >= 18) eveningRelax.add(d);
    if (h < 3) eveningRelax.add(shiftDay(d, -1));
  }

  const out = new Map<string, Set<Condition>>();
  for (const n of nights) {
    const prev = shiftDay(n.date, -1);
    const c = new Set<Condition>();
    const ws = byDay.get(prev) ?? [];
    const load = ws.reduce((a, w) => a + (w.trainingLoad ?? 0), 0);
    if (!ws.length) c.add("restDay");
    if (load > 0 && load >= hardCut) c.add("hardDay");
    if (ws.some((w) => {
      const end = new Date(new Date(w.startTime.slice(0, 19)).getTime() + w.durationSec * 1000);
      return end.getHours() >= 19 || end.getDate() !== new Date(w.startTime.slice(0, 19)).getDate();
    })) c.add("lateSession");
    if ([1, 2, 3].every((k) => byDay.has(shiftDay(n.date, -k)))) c.add("streak3");
    if ((relaxMin.get(prev) ?? 0) >= 5) c.add("relaxDay");
    if (eveningRelax.has(prev)) c.add("eveningRelax");
    const night = history[n.date];
    if (night?.sleepH) {
      if (night.sleepH >= 7.5) c.add("longSleep");
      if (night.sleepH < 6.5) c.add("shortSleep");
    }
    if (night?.bed) {
      const [h, m] = night.bed.split(":").map(Number);
      const mins = h * 60 + m;
      if (mins >= 23 * 60 + 30 || mins < 4 * 60) c.add("lateBed");
    }
    out.set(n.date, c);
  }
  return out;
}

export function hrvDrivers(nights: HrvNight[], conds: Map<string, Set<Condition>>): Finding[] {
  if (nights.length < 10) return [];
  const typical = median(nights.map((n) => n.hrv));
  return CONDITIONS.map((id) => {
    const yes = nights.filter((n) => conds.get(n.date)?.has(id)).map((n) => n.deltaPct);
    const no = nights.filter((n) => !conds.get(n.date)?.has(id)).map((n) => n.deltaPct);
    if (yes.length < 3 || no.length < 3) return { id, n: yes.length, nOther: no.length, diffPct: 0, diffMs: 0, strength: "none" as Strength };
    const diffPct = mean(yes) - mean(no);
    const all = [...yes, ...no];
    const m = mean(all);
    const sd = Math.sqrt(mean(all.map((x) => (x - m) ** 2))) || 1;
    // Standard error of the difference, so a few lucky nights don't count.
    const se = sd * Math.sqrt(1 / yes.length + 1 / no.length);
    const z = Math.abs(diffPct) / se;
    const strength: Strength =
      yes.length >= 5 && no.length >= 5 && z >= 2 && Math.abs(diffPct) >= 3 ? "clear" : yes.length >= 3 && z >= 1.3 && Math.abs(diffPct) >= 2 ? "possible" : "none";
    return { id, n: yes.length, nOther: no.length, diffPct, diffMs: (diffPct / 100) * typical, strength };
  }).sort((a, b) => Math.abs(b.diffPct) - Math.abs(a.diffPct));
}

/**
 * Demo nights with realistic, known effects baked in, so the demo shows
 * what the page finds rather than random noise.
 */
export function demoNightHistory(workouts: Workout[], mindful: MindfulSession[], days = 90): NightHistory {
  let s = 987654321;
  const r = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
  const gauss = () => (r() + r() + r() - 1.5) * 1.15;
  const h: NightHistory = {};
  const today = new Date().toISOString().slice(0, 10);
  for (let i = days - 1; i >= 0; i--) {
    const date = shiftDay(today, -i);
    const sleepH = Math.round((7.1 + gauss() * 0.8) * 10) / 10;
    const bedMin = 22 * 60 + 50 + Math.round(gauss() * 45);
    const bed = `${String(Math.floor(bedMin / 60) % 24).padStart(2, "0")}:${String(bedMin % 60).padStart(2, "0")}`;
    h[date] = { sleepH, bed };
  }
  const base = Object.keys(h).map((date) => ({ date, hrv: 58, base: 58, deltaPct: 0 }));
  const conds = conditionsByNight(base, h, workouts, mindful);
  for (const date of Object.keys(h)) {
    const c = conds.get(date) ?? new Set<Condition>();
    let pct = gauss() * 6 + Math.sin(new Date(date).getTime() / 86400000 / 9) * 2;
    if (c.has("hardDay")) pct -= 9;
    if (c.has("lateSession")) pct -= 6;
    if (c.has("restDay")) pct += 3;
    if (c.has("relaxDay")) pct += 5;
    if (c.has("eveningRelax")) pct += 3;
    if (c.has("shortSleep")) pct -= 8;
    if (c.has("longSleep")) pct += 4;
    if (c.has("lateBed")) pct -= 5;
    h[date] = { ...h[date], hrv: Math.round(58 * (1 + pct / 100)), rhr: Math.round(54 - pct / 6), br: 14.2 };
  }
  return h;
}

/** Demo relaxation sessions: a few a week, some in the evening. */
export function demoMindful(days = 90): MindfulSession[] {
  let s = 1234567;
  const r = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
  const out: MindfulSession[] = [];
  const today = new Date().toISOString().slice(0, 10);
  const types = ["breathing", "meditation", "meditation", "relaxation"] as const;
  for (let i = days - 1; i >= 0; i--) {
    if (r() > 0.5) continue;
    const date = shiftDay(today, -i);
    const evening = r() > 0.45;
    const hour = evening ? 20 + Math.floor(r() * 3) : 7 + Math.floor(r() * 3);
    const type = types[Math.floor(r() * types.length)];
    const min = type === "breathing" ? 3 + Math.floor(r() * 5) : 8 + Math.floor(r() * 15);
    out.push({
      id: `demo:${date}`,
      type,
      start: `${date}T${String(hour).padStart(2, "0")}:${String(Math.floor(r() * 50)).padStart(2, "0")}:00`,
      sec: min * 60,
      source: i % 5 === 0 ? "manual" : "health-connect",
      title: type === "breathing" ? "Breathe" : type === "meditation" ? "Basics" : "Wind down",
    });
  }
  return out.reverse();
}
