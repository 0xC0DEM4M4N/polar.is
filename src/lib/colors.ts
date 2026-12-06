"use client";

import { useMemo } from "react";
import { useTheme } from "next-themes";
import { METRIC_COLORS } from "@/lib/metric-colors";

export { METRIC_COLORS, VOLT } from "@/lib/metric-colors";

export function useChartColors() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  // Memoized so the returned object's identity only changes when the theme
  // actually flips — otherwise every consumer sees a "new" colors object on
  // every render, which is enough to make chart effects re-fire and rebuild
  // the whole Chart.js instance for no reason.
  return useMemo(
    () => ({
      grid: isDark ? "rgba(190,225,215,0.08)" : "rgba(22,32,42,0.07)",
      ticks: isDark ? "rgba(226,238,241,0.68)" : "#55626c",
      tooltipBg: isDark ? "#222e37" : "#ffffff",
      tooltipBorder: isDark ? "rgba(190,225,215,0.16)" : "rgba(22,32,42,0.1)",
      tooltipTitle: isDark ? "#e8f0f2" : "#16202a",
      tooltipBody: isDark ? "rgba(226,238,241,0.8)" : "#3f4b55",
      text: isDark ? "#e8f0f2" : "#16202a",
      textDim: isDark ? "rgba(226,238,241,0.8)" : "#3f4b55",
      textMuted: isDark ? "rgba(226,238,241,0.68)" : "#55626c",
    }),
    [isDark]
  );
}

/**
 * Generic chart palette, kept for existing call sites. The names describe
 * the hue; the values follow the metric system (mint = recovery teal,
 * red = heart rate, blue = body, orange = activity, purple = sleep).
 */
export const CHART_COLORS = {
  mint: METRIC_COLORS.recovery,
  red: METRIC_COLORS.heartRate,
  blue: METRIC_COLORS.body,
  orange: METRIC_COLORS.activity,
  purple: METRIC_COLORS.sleep,
};
