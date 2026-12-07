"use client";

import { useMemo } from "react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { useAuth } from "@/components/providers/auth-provider";
import { useWeightData } from "@/hooks/use-weight-data";
import { getActiveMinutes, getCalories, getRechargeScore, getSleepScore, getSteps } from "@/lib/data-extractors";
import { generateDemoActivity, generateDemoRecharge, generateDemoSleep, generateDemoWeight } from "@/lib/demo-data";
import { sessionDay } from "@/lib/mindful";
import type { Series, SeriesSet } from "@/lib/trends";
import type { ActivityData, RechargeData, SleepData } from "@/types/polar";

type Raw = Record<string, unknown>;
const put = (s: Series, d: string, v: number | null | undefined) => {
  if (v != null && Number.isFinite(v) && v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d)) s.set(d, v);
};
const add = (s: Series, d: string, v: number) => s.set(d, (s.get(d) ?? 0) + v);

/** Every Trends metric as a daily series, from everything polar.is knows. */
export function useTrendSeries(sleep: SleepData | null, recharge: RechargeData | null, activity: ActivityData | null, isDemo: boolean) {
  const { workouts, nightHistory, mindful } = useDashboard();
  const { profile, isLoggedIn } = useAuth();
  const weight = useWeightData(isLoggedIn && !isDemo, 800);

  return useMemo(() => {
    const s: SeriesSet = {};
    const series = (id: string) => (s[id] ??= new Map());
    const first: Record<string, string | null> = {};

    for (const [d, n] of Object.entries(nightHistory)) {
      put(series("sleepH"), d, n.sleepH);
      put(series("hrv"), d, n.hrv);
      put(series("rhr"), d, n.rhr);
      put(series("breathing"), d, n.br);
    }
    const nights = (isDemo ? generateDemoSleep(120) : ((sleep?.nights as unknown[]) ?? [])) as Raw[];
    for (const n of nights) {
      const d = String(n.date ?? n.sleep_start_time ?? "").slice(0, 10);
      put(series("sleepScore"), d, getSleepScore(n as never));
    }
    const recs = (isDemo ? generateDemoRecharge(120) : ((recharge?.recharges ?? recharge?.nightly_recharges ?? []) as unknown[])) as Raw[];
    for (const r of recs) put(series("recharge"), String(r.date ?? "").slice(0, 10), getRechargeScore(r as never));
    const acts = (isDemo ? generateDemoActivity(120) : Array.isArray(activity) ? activity : ((activity as { activities?: unknown[] } | null)?.activities ?? [])) as Raw[];
    for (const a of acts) {
      const d = String(a.date ?? a.start_time ?? "").slice(0, 10);
      put(series("steps"), d, getSteps(a as never));
      put(series("activeMin"), d, getActiveMinutes(a as never));
      put(series("calories"), d, getCalories(a as never));
    }

    // Training: totals per day; days without sessions count as 0 from the first session on.
    const load = series("load");
    const sessions = series("sessions");
    const dist = series("distance");
    const ri = new Map<string, number[]>();
    for (const w of workouts) {
      const d = w.startTime.slice(0, 10);
      add(sessions, d, 1);
      if (w.trainingLoad) add(load, d, w.trainingLoad);
      if (w.distanceM) add(dist, d, w.distanceM / 1000);
      if (w.runningIndex) ri.set(d, [...(ri.get(d) ?? []), w.runningIndex]);
    }
    for (const [d, v] of ri) series("runningIndex").set(d, v.reduce((a, b) => a + b, 0) / v.length);
    const firstWorkout = workouts.length ? workouts[workouts.length - 1].startTime.slice(0, 10) : null;
    first.load = first.sessions = first.distance = firstWorkout;

    const relax = series("relax");
    for (const m of mindful.sessions) add(relax, sessionDay(m), m.sec / 60);
    first.relax = mindful.sessions.length ? mindful.sessions.map(sessionDay).sort()[0] : null;

    const entries = isDemo ? generateDemoWeight(180) : weight.entries;
    for (const e of entries) put(series("weight"), e.date.slice(0, 10), e.weightKg);

    return { series: s, first, target: isDemo ? 62 : profile?.targetWeightKg ?? null };
  }, [nightHistory, sleep, recharge, activity, workouts, mindful.sessions, weight.entries, isDemo, profile?.targetWeightKg]);
}
