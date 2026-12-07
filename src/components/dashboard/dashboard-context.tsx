"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/components/providers/auth-provider";
import { usePolarData } from "@/hooks/use-polar-data";
import { getAvailableDateBounds } from "@/lib/data-extractors";
import { daysBetween } from "@/lib/formatters";
import { normalizeWorkouts, type Workout } from "@/lib/workouts";
import { generateDemoWorkoutsRaw } from "@/lib/demo-workouts";
import { useSessionSummaries, type SummaryState } from "@/hooks/use-session-summaries";
import { useMindful } from "@/hooks/use-mindful";
import { useImported } from "@/hooks/use-imported";
import { useNightHistory } from "@/hooks/use-night-history";
import type { NightHistory } from "@/lib/night-history";

type PolarData = ReturnType<typeof usePolarData>;

interface DashboardContextValue extends PolarData {
  isDemo: boolean;
  /** Logged in or in demo mode, so there is something to show. */
  showDashboard: boolean;
  /** Polar training sessions, normalised and newest first (demo sessions in demo mode). */
  workouts: Workout[];
  /** Per-session best efforts, zone split and route fingerprint, keyed by detailId. */
  summaries: SummaryState["summaries"];
  /** Background detail fetch progress, or null. */
  summariesSyncing: SummaryState["syncing"];
  /** Relaxation and breathing sessions, with add/remove and the Health Connect link. */
  mindful: ReturnType<typeof useMindful>;
  /** Nightly HRV and sleep, beyond Polar's ~28-day window where saved. */
  nightHistory: NightHistory;
  /** Reload imported sessions after an import. */
  refreshImported: () => Promise<void>;

  // Shared period, kept here (not per page) so it survives moving between
  // sections, just as it did when everything was one tabbed page.
  range: number;
  /** Set when a custom from/to is picked, so periods end on that date rather than today. */
  rangeEnd: string | undefined;
  customFrom: string;
  customTo: string;
  dateBounds: { min: string; max: string } | null;
  selectPreset: (days: number) => void;
  setCustomFrom: (from: string) => void;
  setCustomTo: (to: string) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function useDashboard() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error("useDashboard must be used within DashboardProvider");
  return ctx;
}

export function DashboardProvider({ children }: { children: ReactNode }) {
  const { isLoggedIn, isDemo } = useAuth();
  const showDashboard = isLoggedIn || isDemo;
  // Lives in the dashboard layout, which stays mounted across section
  // navigations, so Polar data is fetched once, not once per page.
  const polar = usePolarData(showDashboard && !isDemo);

  const [range, setRange] = useState(14);
  const [rangeEnd, setRangeEnd] = useState<string | undefined>(undefined);
  const [customFrom, setCustomFromState] = useState("");
  const [customTo, setCustomToState] = useState("");

  // The date-range picker can only offer dates that actually have data.
  // Polar's AccessLink endpoints return whatever rolling window they feel
  // like (not a range this app can query), so "available" means whatever
  // span showed up in the one fetch already in state. Demo data is generated
  // on request, so demo mode gets a generous fixed window instead.
  const today = new Date().toISOString().split("T")[0];
  const dateBounds = useMemo(() => {
    if (isDemo) {
      const min = new Date();
      min.setDate(min.getDate() - 90);
      return { min: min.toISOString().split("T")[0], max: today };
    }
    return getAvailableDateBounds(polar.sleep, polar.recharge, polar.activity);
  }, [isDemo, polar.sleep, polar.recharge, polar.activity, today]);

  const liveWorkouts = useMemo(
    () => normalizeWorkouts(isDemo ? generateDemoWorkoutsRaw() : polar.exercises),
    [isDemo, polar.exercises]
  );
  const imported = useImported(isDemo, showDashboard);
  // Imported history fills in behind what Polar's API returns (live data wins for the same session).
  const workouts = useMemo(() => {
    if (!imported.sessions.length) return liveWorkouts;
    const seen = new Set(liveWorkouts.map((w) => w.startTime.slice(0, 16)));
    const extra = imported.sessions.map((x) => x.w).filter((w) => !seen.has(w.startTime.slice(0, 16)));
    return [...liveWorkouts, ...extra].sort((a, b) => b.startTime.localeCompare(a.startTime));
  }, [liveWorkouts, imported.sessions]);

  const { summaries: liveSummaries, syncing: summariesSyncing } = useSessionSummaries(liveWorkouts, isDemo, showDashboard);
  const summaries = useMemo(() => {
    const out: SummaryState["summaries"] = {};
    for (const x of imported.sessions) if (x.s && x.w.detailId) out[x.w.detailId] = x.s;
    return { ...out, ...liveSummaries };
  }, [imported.sessions, liveSummaries]);
  const mindful = useMindful(isDemo, showDashboard, workouts);
  const nightHistory = useNightHistory(isDemo, showDashboard, polar.sleep, polar.recharge, workouts, mindful.sessions);

  function applyCustomRange(from: string, to: string) {
    if (!from || !to || from > to) return;
    setRange(daysBetween(from, to));
    setRangeEnd(to);
  }

  const value: DashboardContextValue = {
    ...polar,
    isDemo,
    showDashboard,
    workouts,
    summaries,
    summariesSyncing,
    mindful,
    nightHistory,
    refreshImported: imported.refresh,
    range,
    rangeEnd,
    customFrom,
    customTo,
    dateBounds,
    selectPreset(days) {
      setRange(days);
      setRangeEnd(undefined);
      setCustomFromState("");
      setCustomToState("");
    },
    setCustomFrom(from) {
      setCustomFromState(from);
      applyCustomRange(from, customTo);
    },
    setCustomTo(to) {
      setCustomToState(to);
      applyCustomRange(customFrom, to);
    },
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}
