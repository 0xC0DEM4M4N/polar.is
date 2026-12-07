"use client";

import { useEffect, useState } from "react";
import { normalizeWorkoutDetail, type WorkoutDetail } from "@/lib/workouts";
import { generateDemoWorkoutDetailRaw } from "@/lib/demo-workouts";

type State =
  | { status: "loading" }
  | { status: "ready"; detail: WorkoutDetail }
  /** Polar no longer serves samples for this session (older than 30 days and never opened here). */
  | { status: "unavailable" }
  | { status: "error" };

/** Samples, zones and route for one session. Only sessions with a hashed id have these. */
export function useWorkoutDetail(detailId: string | null, isDemo: boolean): State {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    // Imported sessions keep only summaries, not second-by-second samples.
    if (!detailId || detailId.startsWith("imp:")) {
      setState({ status: "unavailable" });
      return;
    }
    if (isDemo) {
      const raw = generateDemoWorkoutDetailRaw(detailId);
      const detail = raw ? normalizeWorkoutDetail(raw) : null;
      setState(detail ? { status: "ready", detail } : { status: "unavailable" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    fetch(`/api/proxy/exercises/${encodeURIComponent(detailId)}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 404) return setState({ status: "unavailable" });
        if (!r.ok) return setState({ status: "error" });
        const detail = normalizeWorkoutDetail((await r.json()) as Record<string, unknown>);
        setState(detail ? { status: "ready", detail } : { status: "error" });
      })
      .catch(() => !cancelled && setState({ status: "error" }));
    return () => {
      cancelled = true;
    };
  }, [detailId, isDemo]);

  return state;
}
