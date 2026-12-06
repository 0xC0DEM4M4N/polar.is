"use client";

import { useCallback, useEffect, useState } from "react";
import type { WeeklyGoal } from "@/lib/goals";

const DEMO_KEY = "polar.demoGoal";
const DEMO_DEFAULT: WeeklyGoal = { type: "distance", target: 30 };

/** Your weekly goal: stored server-side when signed in, in this browser in demo mode. */
export function useGoal(isDemo: boolean) {
  const [goal, setGoalState] = useState<WeeklyGoal | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (isDemo) {
      try {
        const saved = localStorage.getItem(DEMO_KEY);
        setGoalState(saved ? (JSON.parse(saved) as WeeklyGoal) : DEMO_DEFAULT);
      } catch {
        setGoalState(DEMO_DEFAULT);
      }
      setLoaded(true);
      return;
    }
    fetch("/api/auth/goals")
      .then((r) => (r.ok ? (r.json() as Promise<{ goal: WeeklyGoal | null }>) : { goal: null }))
      .then((d: { goal: WeeklyGoal | null }) => setGoalState(d.goal))
      .catch(() => setGoalState(null))
      .finally(() => setLoaded(true));
  }, [isDemo]);

  const saveGoal = useCallback(
    async (next: WeeklyGoal | null) => {
      if (isDemo) {
        try {
          if (next) localStorage.setItem(DEMO_KEY, JSON.stringify(next));
          else localStorage.removeItem(DEMO_KEY);
        } catch {
          /* no storage: keep it for this visit only */
        }
        setGoalState(next);
        return true;
      }
      const r = await fetch("/api/auth/goals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal: next }) });
      if (r.ok) setGoalState(next);
      return r.ok;
    },
    [isDemo]
  );

  return { goal, loaded, saveGoal };
}
