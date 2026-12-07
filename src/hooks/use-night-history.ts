"use client";

import { useEffect, useMemo, useState } from "react";
import { mergeRecharge, mergeSleep, type NightHistory } from "@/lib/night-history";
import { demoNightHistory } from "@/lib/hrv-drivers";
import type { MindfulSession } from "@/lib/mindful";
import type { Workout } from "@/lib/workouts";

/**
 * Every night we know about: the history saved on the server, topped up
 * with whatever Polar returned this visit.
 */
export function useNightHistory(
  isDemo: boolean,
  enabled: boolean,
  sleep: unknown,
  recharge: unknown,
  workouts: Workout[],
  mindful: MindfulSession[],
) {
  const [saved, setSaved] = useState<NightHistory>({});

  useEffect(() => {
    if (!enabled || isDemo) return;
    fetch("/api/nights")
      .then((r) => (r.ok ? (r.json() as Promise<{ nights: NightHistory }>) : { nights: {} }))
      .then((d: { nights: NightHistory }) => setSaved(d.nights))
      .catch(() => {});
  }, [enabled, isDemo]);

  return useMemo(() => {
    // Demo: a long synthetic history, with the demo's own recent nights on top so every page agrees.
    if (isDemo) return mergeRecharge(mergeSleep(demoNightHistory(workouts, mindful.filter((s) => s.source !== "polar")), sleep), recharge);
    return mergeRecharge(mergeSleep(saved, sleep), recharge);
  }, [isDemo, saved, sleep, recharge, workouts, mindful]);
}
