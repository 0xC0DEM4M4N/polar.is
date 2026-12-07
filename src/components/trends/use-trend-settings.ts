"use client";

import { useEffect, useState } from "react";
import { PRESET_VIEWS } from "@/lib/trends";

export type CompareWith = "previous" | "normal" | "lastYear";
export interface TrendSettings {
  spokes: string[];
  view: string; // a preset key, a saved view's name, or "custom"
  compare: CompareWith;
  showPrevious: boolean;
  showLastYear: boolean;
  saved: { name: string; spokes: string[] }[];
}

const KEY = "polar.trends.v1";
const DEFAULTS: TrendSettings = { spokes: PRESET_VIEWS.allRound, view: "allRound", compare: "previous", showPrevious: true, showLastYear: false, saved: [] };

/** Your Trends layout, remembered in this browser. */
export function useTrendSettings() {
  const [settings, setSettings] = useState<TrendSettings>(DEFAULTS);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setSettings({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<TrendSettings>) });
    } catch {
      /* storage blocked: defaults */
    }
  }, []);
  const update = (patch: Partial<TrendSettings>) =>
    setSettings((cur) => {
      const next = { ...cur, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* keep for this visit */
      }
      return next;
    });
  return { settings, update };
}
