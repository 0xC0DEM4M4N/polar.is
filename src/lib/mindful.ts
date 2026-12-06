import type { Workout } from "@/lib/workouts";

export const MINDFUL_TYPES = ["breathing", "meditation", "relaxation", "movement"] as const;
export type MindfulType = (typeof MINDFUL_TYPES)[number];
export type MindfulSource = "manual" | "health-connect" | "polar";

export interface MindfulSession {
  id: string;
  type: MindfulType;
  /** ISO start time (with offset, or local time with no offset). */
  start: string;
  sec: number;
  source: MindfulSource;
  title?: string;
}

const MAX_SESSIONS = 800;

export function isMindfulType(t: unknown): t is MindfulType {
  return typeof t === "string" && (MINDFUL_TYPES as readonly string[]).includes(t);
}

/** Newest first, de-duplicated by id, capped. */
export function mergeSessions(existing: MindfulSession[], incoming: MindfulSession[]): MindfulSession[] {
  const byId = new Map(existing.map((s) => [s.id, s]));
  for (const s of incoming) byId.set(s.id, s);
  return [...byId.values()].sort((a, b) => (a.start < b.start ? 1 : -1)).slice(0, MAX_SESSIONS);
}

/**
 * Sessions from the HC Webhook Android app's payload: a `mindfulness` array
 * of { session_type, title?, start_time, end_time, duration_seconds }.
 */
export function fromHealthConnect(payload: unknown): MindfulSession[] {
  const list = (payload as { mindfulness?: unknown })?.mindfulness;
  if (!Array.isArray(list)) return [];
  const map: Record<string, MindfulType> = { breathing: "breathing", meditation: "meditation", movement: "movement" };
  const out: MindfulSession[] = [];
  for (const raw of list.slice(0, 500)) {
    const r = raw as Record<string, unknown>;
    const start = typeof r.start_time === "string" ? r.start_time : null;
    const sec = Number(r.duration_seconds);
    if (!start || Number.isNaN(Date.parse(start)) || !Number.isFinite(sec) || sec < 30 || sec > 6 * 3600) continue;
    const title = typeof r.title === "string" ? r.title.slice(0, 80) : undefined;
    out.push({
      id: `hc:${start}`,
      type: map[String(r.session_type)] ?? "relaxation",
      start,
      sec: Math.round(sec),
      source: "health-connect",
      ...(title ? { title } : {}),
    });
  }
  return out;
}

/** Yoga, Pilates, stretching and mobility sessions recorded on the watch. */
export function mindfulFromWorkouts(workouts: Workout[]): MindfulSession[] {
  return workouts
    .filter((w) => /YOGA|PILATES|STRETCH|MOBILITY|BREATH|MEDITAT/.test(`${w.sport} ${w.detailedSport ?? ""}`))
    .map((w) => ({ id: `polar:${w.id}`, type: "movement" as const, start: w.startTime, sec: w.durationSec, source: "polar" as const }));
}

/** Local calendar date of a session, "YYYY-MM-DD". */
export function sessionDay(s: Pick<MindfulSession, "start">): string {
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(s.start)) return s.start.slice(0, 10);
  const d = new Date(s.start);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local hour the session started. */
export function sessionHour(s: Pick<MindfulSession, "start">): number {
  if (!/[zZ]|[+-]\d{2}:?\d{2}$/.test(s.start)) return Number(s.start.slice(11, 13));
  return new Date(s.start).getHours();
}
