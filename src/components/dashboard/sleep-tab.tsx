"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { StatCard } from "@/components/ui/stat-card";
import { NoDataBanner } from "@/components/ui/no-data-banner";
import { BarChart } from "@/components/charts/bar-chart";
import { LineChart } from "@/components/charts/line-chart";
import { extractSleep, getSleepDuration, getSleepScore, getSleepStages } from "@/lib/data-extractors";
import { generateDemoSleep } from "@/lib/demo-data";
import { getDays, avg, weekOverWeekDelta } from "@/lib/formatters";
import { CHART_COLORS } from "@/lib/colors";
import type { SleepData } from "@/types/polar";

interface SleepTabProps {
  sleep: SleepData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function SleepTab({ sleep, range, rangeEnd, isDemo }: SleepTabProps) {
  const t = useTranslations("dashboard");
  const days = getDays(range, rangeEnd);

  const sleepList = useMemo(() => {
    const raw = isDemo ? { nights: generateDemoSleep(range, rangeEnd) } : sleep;
    return extractSleep(raw, days);
  }, [sleep, range, isDemo, days]);

  const durations = sleepList.map((s) => getSleepDuration(s));
  const scores = sleepList.map((s) => getSleepScore(s));
  const avgSleep = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
  const avgScore = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const nights7h = durations.filter((d) => d >= 7).length;

  const labels = days.map((d) => new Date(d).toLocaleDateString(undefined, { weekday: "short" }));
  const hasData = isDemo || durations.some(Boolean) || scores.some(Boolean);

  const stages = sleepList.map((s) => getSleepStages(s));
  const hasStageData = stages.some((s) => s.deep || s.light || s.rem);

  return (
    <div>
      {!hasData && (
        <NoDataBanner
          title="No sleep data found"
          message={
            <>
              <strong style={{ color: "var(--text)" }}>Wear your Polar device to bed</strong> and sync with the Polar
              Flow app. Sleep data appears after your first night wearing the device.
            </>
          }
        />
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5">
        <div className="lg:col-span-2 rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Sleep Duration</h2>
              <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Hours per night</div>
            </div>
            <div className="text-[10px] px-2.5 py-1 rounded-full whitespace-nowrap" style={{ border: "1px solid var(--border)", color: "var(--text-muted)" }}>
              {avgSleep ? `${avgSleep.toFixed(1)} h avg` : "—"}
            </div>
          </div>
          <BarChart
            labels={labels}
            datasets={[
              {
                label: "Hours",
                data: durations,
                backgroundColor: "#7C5CFF40",
                borderColor: "#7C5CFF",
                borderWidth: 1,
                borderRadius: 3,
              },
            ]}
            height={220}
            ariaLabel={`Sleep duration over the last ${range} nights, averaging ${avgSleep ? avgSleep.toFixed(1) : "no data"} hours per night`}
          />
        </div>
        <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Sleep Score</h2>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Polar quality score (0–100)</div>
          </div>
          <LineChart
            labels={labels}
            datasets={[
              {
                label: "Score",
                data: scores,
                borderColor: "#7C5CFF",
                backgroundColor: "transparent",
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2,
              },
            ]}
            height={220}
            ariaLabel={`Sleep score over the last ${range} nights, averaging ${avgScore || "no data"} out of 100`}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5">
        <StatCard label={t("stats.avgSleep")} value={avgSleep ? avgSleep.toFixed(1) : "—"} unit="h" delta={weekOverWeekDelta(durations, true)} />
        <StatCard label={t("stats.avgScore")} value={avgScore || "—"} delta={weekOverWeekDelta(scores, true)} />
        <StatCard label={t("stats.nights7h")} value={nights7h || "—"} />
      </div>
      <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <div className="mb-4">
          <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Sleep Architecture</h2>
          <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Deep / light / REM composition per night</div>
        </div>
        {hasStageData ? (
          <BarChart
            labels={labels}
            stacked
            showLegend
            datasets={[
              { label: "Deep", data: stages.map((s) => s.deep || null), backgroundColor: "#4B2FD1", borderRadius: 2 },
              { label: "Light", data: stages.map((s) => s.light || null), backgroundColor: "#B3A3FF", borderRadius: 2 },
              { label: "REM", data: stages.map((s) => s.rem || null), backgroundColor: "#7C5CFF", borderRadius: 2 },
            ]}
            height={220}
            ariaLabel={`Sleep stage composition over the last ${range} nights: deep, light, and REM sleep hours per night`}
          />
        ) : (
          <div className="h-[220px] flex items-center justify-center text-sm" style={{ color: "var(--text-muted)" }}>
            No stage data yet
          </div>
        )}
      </div>
    </div>
  );
}
