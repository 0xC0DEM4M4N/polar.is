"use client";

import { useEffect, useState } from "react";
import { generateDemoWorkoutDetailRaw } from "@/lib/demo-workouts";
import { normalizeWorkoutDetail, type Workout } from "@/lib/workouts";
import { simplifyRoute, type RouteLine } from "@/lib/route-overview";
import type { ImportedSession } from "@/lib/polar-export";

/** All your routes, simplified, for the heatmap. */
export function useRouteOverview(isDemo: boolean, workouts: Workout[]) {
  const [routes, setRoutes] = useState<RouteLine[] | null>(null);
  useEffect(() => {
    if (isDemo) {
      setRoutes(
        workouts
          .filter((w) => w.hasRoute)
          .map((w) => {
            const raw = generateDemoWorkoutDetailRaw(w.id);
            const d = raw ? normalizeWorkoutDetail(raw) : null;
            return d ? simplifyRoute(d) : null;
          })
          .filter((r): r is RouteLine => r != null)
      );
      return;
    }
    Promise.all([
      fetch("/api/proxy/route-overview").then((r) => (r.ok ? (r.json() as Promise<{ routes: RouteLine[] }>) : { routes: [] })),
      fetch("/api/import").then((r) => (r.ok ? (r.json() as Promise<{ sessions: ImportedSession[] }>) : { sessions: [] })),
    ])
      .then(([live, imp]) => {
        const ids = new Set(live.routes.map((r) => r.date + r.family));
        const extra = imp.sessions.map((x) => x.r).filter((r): r is RouteLine => r != null && !ids.has(r.date + r.family));
        setRoutes([...live.routes, ...extra]);
      })
      .catch(() => setRoutes([]));
  }, [isDemo, workouts]);
  return routes;
}
