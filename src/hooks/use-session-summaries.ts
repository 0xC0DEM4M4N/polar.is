"use client";

import { useEffect, useMemo, useState } from "react";
import { normalizeWorkoutDetail, type Workout } from "@/lib/workouts";
import { summarizeDetail, type SessionSummary } from "@/lib/session-summary";
import { generateDemoWorkoutDetailRaw } from "@/lib/demo-workouts";

const POLAR_WINDOW_DAYS = 30;
const MAX_PER_VISIT = 25;
const GAP_MS = 400;

export interface SummaryState {
  /** Keyed by the workout's detailId. */
  summaries: Record<string, SessionSummary>;
  /** Background fetch progress, or null when nothing is left to fetch. */
  syncing: { done: number; total: number } | null;
}

/**
 * Per-session summaries (best efforts, zone split, route fingerprint) for
 * every workout polar.is has detail for.
 *
 * Polar only serves a session's samples for 30 days after upload, so recent
 * sessions without a summary are fetched in the background, one at a time.
 * The server caches each detail and its summary, so this happens once per
 * session, and records and routes keep working long after Polar drops it.
 */
export function useSessionSummaries(workouts: Workout[], isDemo: boolean, enabled: boolean): SummaryState {
  const [summaries, setSummaries] = useState<Record<string, SessionSummary>>({});
  const [syncing, setSyncing] = useState<SummaryState["syncing"]>(null);

  // Demo sessions are generated on the device, so summarise them directly.
  const demo = useMemo(() => {
    if (!isDemo) return null;
    const out: Record<string, SessionSummary> = {};
    for (const w of workouts) {
      if (!w.detailId) continue;
      const raw = generateDemoWorkoutDetailRaw(w.detailId);
      const d = raw ? normalizeWorkoutDetail(raw) : null;
      if (d) out[w.detailId] = summarizeDetail(d);
    }
    return out;
  }, [isDemo, workouts]);

  const idsKey = workouts.map((w) => w.detailId ?? "").join(",");

  useEffect(() => {
    if (isDemo || !enabled || !workouts.length) return;
    let cancelled = false;

    (async () => {
      let known: Record<string, SessionSummary> = {};
      try {
        const r = await fetch("/api/proxy/exercise-summaries");
        if (r.ok) known = (await r.json()) as Record<string, SessionSummary>;
      } catch {
        /* offline or not signed in: nothing to show yet */
      }
      if (cancelled) return;
      setSummaries(known);

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - POLAR_WINDOW_DAYS);
      const since = cutoff.toISOString().slice(0, 19);
      const todo = workouts
        .filter((w) => w.detailId && !known[w.detailId] && w.startTime >= since)
        .slice(0, MAX_PER_VISIT);
      if (!todo.length) return;

      setSyncing({ done: 0, total: todo.length });
      for (let i = 0; i < todo.length && !cancelled; i++) {
        const id = todo[i].detailId!;
        try {
          const r = await fetch(`/api/proxy/exercises/${encodeURIComponent(id)}`);
          if (r.ok) {
            const d = normalizeWorkoutDetail((await r.json()) as Record<string, unknown>);
            if (d && !cancelled) setSummaries((s) => ({ ...s, [id]: summarizeDetail(d) }));
          }
        } catch {
          /* skip this one; it's retried on the next visit */
        }
        if (!cancelled) setSyncing({ done: i + 1, total: todo.length });
        await new Promise((res) => setTimeout(res, GAP_MS));
      }
      if (!cancelled) setSyncing(null);
    })();

    return () => {
      cancelled = true;
    };
    // Re-run only when the set of sessions changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, isDemo, enabled]);

  return { summaries: demo ?? summaries, syncing: isDemo ? null : syncing };
}
