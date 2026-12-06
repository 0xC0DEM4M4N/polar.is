"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { mergeSessions, mindfulFromWorkouts, type MindfulSession, type MindfulType } from "@/lib/mindful";
import { demoMindful } from "@/lib/hrv-drivers";
import type { Workout } from "@/lib/workouts";

export interface MindfulConnection {
  created: string;
  lastSync: string | null;
  lastCount: number;
}

const DEMO_KEY = "polar.demoMindful";

/**
 * Relaxation and breathing sessions: logged by hand, synced from Health
 * Connect, plus yoga and mobility sessions recorded on the watch.
 */
export function useMindful(isDemo: boolean, enabled: boolean, workouts: Workout[]) {
  const [stored, setStored] = useState<MindfulSession[]>([]);
  const [connection, setConnection] = useState<MindfulConnection | null>(null);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    if (isDemo) {
      let extra: MindfulSession[] = [];
      try {
        extra = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]") as MindfulSession[];
      } catch {
        /* no storage */
      }
      setStored(mergeSessions(demoMindful(), extra));
      setConnection({ created: new Date().toISOString(), lastSync: new Date(Date.now() - 3 * 3600000).toISOString(), lastCount: 2 });
      setLoaded(true);
      return;
    }
    try {
      const r = await fetch("/api/mindful");
      if (r.ok) {
        const d = (await r.json()) as { sessions: MindfulSession[]; connection: MindfulConnection | null };
        setStored(d.sessions);
        setConnection(d.connection);
      }
    } finally {
      setLoaded(true);
    }
  }, [isDemo, enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const add = useCallback(
    async (type: MindfulType, minutes: number, start: string): Promise<MindfulSession | null> => {
      if (isDemo) {
        const s: MindfulSession = { id: `m:${Date.now()}`, type, start, sec: Math.round(minutes * 60), source: "manual" };
        try {
          const extra = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]") as MindfulSession[];
          localStorage.setItem(DEMO_KEY, JSON.stringify([...extra, s]));
        } catch {
          /* keep for this visit */
        }
        setStored((cur) => mergeSessions(cur, [s]));
        return s;
      }
      const r = await fetch("/api/mindful", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, minutes, start }) });
      if (!r.ok) return null;
      const { session } = (await r.json()) as { session: MindfulSession };
      setStored((cur) => mergeSessions(cur, [session]));
      return session;
    },
    [isDemo]
  );

  const remove = useCallback(
    async (id: string) => {
      if (isDemo) {
        try {
          const extra = JSON.parse(localStorage.getItem(DEMO_KEY) || "[]") as MindfulSession[];
          localStorage.setItem(DEMO_KEY, JSON.stringify(extra.filter((s) => s.id !== id)));
        } catch {
          /* ignore */
        }
        setStored((cur) => cur.filter((s) => s.id !== id));
        return true;
      }
      const r = await fetch(`/api/mindful?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (r.ok) setStored((cur) => cur.filter((s) => s.id !== id));
      return r.ok;
    },
    [isDemo]
  );

  const sessions = useMemo(() => mergeSessions(stored, mindfulFromWorkouts(workouts)), [stored, workouts]);
  return { sessions, connection, loaded, add, remove, refresh };
}
