import type { Workout } from "@/lib/workouts";
import { weekStart } from "@/lib/fitness";

export type GoalType = "distance" | "time" | "sessions";

export interface WeeklyGoal {
  type: GoalType;
  /** km for distance, hours for time, count for sessions. */
  target: number;
}

export function isValidGoal(g: unknown): g is WeeklyGoal {
  const x = g as WeeklyGoal;
  return (
    !!x &&
    (x.type === "distance" || x.type === "time" || x.type === "sessions") &&
    typeof x.target === "number" &&
    x.target > 0 &&
    x.target <= (x.type === "distance" ? 1000 : x.type === "time" ? 50 : 30)
  );
}

function valueOf(ws: Workout[], type: GoalType): number {
  if (type === "sessions") return ws.length;
  if (type === "time") return ws.reduce((a, w) => a + w.durationSec, 0) / 3600;
  return ws.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 1000;
}

/** This week's progress plus how many weeks in a row (before this one) hit the target. */
export function goalProgress(goal: WeeklyGoal, workouts: Workout[], today = new Date()) {
  const thisWeek = weekStart(today.toISOString().slice(0, 10));
  const byWeek = new Map<string, Workout[]>();
  for (const w of workouts) {
    const k = weekStart(w.startTime);
    byWeek.set(k, [...(byWeek.get(k) ?? []), w]);
  }
  const current = valueOf(byWeek.get(thisWeek) ?? [], goal.type);
  let streak = 0;
  const d = new Date(thisWeek + "T12:00:00Z");
  for (;;) {
    d.setUTCDate(d.getUTCDate() - 7);
    if (valueOf(byWeek.get(d.toISOString().slice(0, 10)) ?? [], goal.type) >= goal.target) streak++;
    else break;
  }
  // This week counts towards the streak once it's met.
  if (current >= goal.target) streak++;
  const dow = (today.getUTCDay() + 6) % 7; // 0 = Monday
  return { current, pct: Math.min(1, current / goal.target), streak, daysLeft: 6 - dow };
}
