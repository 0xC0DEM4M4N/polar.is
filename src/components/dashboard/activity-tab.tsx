"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { RecentWorkouts } from "@/components/workouts/recent-workouts";
import { StatCard } from "@/components/ui/stat-card";
import { NoDataBanner } from "@/components/ui/no-data-banner";
import { BarChart } from "@/components/charts/bar-chart";
import { extractActivity, getSteps, getCalories, getActiveMinutes } from "@/lib/data-extractors";
import { generateDemoActivity } from "@/lib/demo-data";
import { getDays, weekOverWeekDelta } from "@/lib/formatters";
import { CHART_COLORS } from "@/lib/colors";
import type { ActivityData } from "@/types/polar";

interface ActivityTabProps {
  activity: ActivityData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function ActivityTab({ activity, range, rangeEnd, isDemo }: ActivityTabProps) {
  const t = useTranslations("dashboard");
  const ta = useTranslations("dailyActivity");
  const format = useFormatter();
  const days = useMemo(() => getDays(range, rangeEnd), [range, rangeEnd]);

  const activityList = useMemo(() => {
    const raw = isDemo ? { activities: generateDemoActivity(range, rangeEnd) } : activity;
    return extractActivity(raw, days);
  }, [activity, range, rangeEnd, isDemo, days]);

  const stepsList = activityList.map((a) => getSteps(a));
  const calsList = activityList.map((a) => getCalories(a));
  const activeList = activityList.map((a) => getActiveMinutes(a));

  const avgSteps = stepsList.length ? Math.round(stepsList.reduce((a, b) => a + b, 0) / stepsList.length) : 0;
  const avgCals = calsList.length ? Math.round(calsList.reduce((a, b) => a + b, 0) / calsList.length) : 0;
  const goalDays = stepsList.filter((s) => s >= 10000).length;
  const avgActive = activeList.length ? Math.round(activeList.reduce((a, b) => a + b, 0) / activeList.length) : 0;

  // Weekday names repeat after 7 days, so longer ranges label by date.
  const labels = days.map((d) =>
    format.dateTime(new Date(d + "T12:00:00"), range <= 7 ? { weekday: "short" } : { day: "numeric", month: "short" })
  );
  const hasData = isDemo || stepsList.some(Boolean) || calsList.some(Boolean);

  return (
    <div>
      {!hasData && (
        <NoDataBanner
          title="No activity data found"
          message={
            <>
              <strong style={{ color: "var(--text)" }}>Sync your watch with the Polar Flow app</strong> — open the app
              on your phone, pull down to refresh, and wait for the sync to complete. Activity data (steps, calories)
              appears after you wear your device during the day.
            </>
          }
        />
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
        <StatCard label={t("stats.avgSteps")} value={avgSteps ? avgSteps.toLocaleString() : "—"} color={CHART_COLORS.orange} delta={weekOverWeekDelta(stepsList, true)} />
        <StatCard label={t("stats.avgKcal")} value={avgCals ? avgCals.toLocaleString() : "—"} color={CHART_COLORS.orange} delta={weekOverWeekDelta(calsList, true)} />
        <StatCard label={t("stats.goalDays")} value={goalDays || "—"} color={CHART_COLORS.orange} />
        <StatCard label={t("stats.avgActive")} value={avgActive || "—"} unit="min" color={CHART_COLORS.orange} delta={weekOverWeekDelta(activeList, true)} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="rounded-3xl p-5 sm:p-6" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{ta("stepsTitle")}</h2>
            <div className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>{ta("stepsSub", { met: goalDays, total: stepsList.length })}</div>
          </div>
          <BarChart
            labels={labels}
            datasets={[
              {
                label: "Steps",
                data: stepsList,
                backgroundColor: `${CHART_COLORS.orange}40`,
                borderColor: CHART_COLORS.orange,
                borderWidth: 1,
                borderRadius: 3,
              },
            ]}
            height={220}
            ariaLabel={`Daily steps over the last ${range} days, averaging ${avgSteps ? avgSteps.toLocaleString() : "no data"} against a 10,000 step goal, met on ${goalDays} of ${range} days`}
          />
        </div>
        <div className="rounded-3xl p-5 sm:p-6" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{ta("kcalTitle")}</h2>
            <div className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>{ta("kcalSub")}</div>
          </div>
          <BarChart
            labels={labels}
            datasets={[
              {
                label: "kcal",
                data: calsList,
                backgroundColor: `${CHART_COLORS.orange}40`,
                borderColor: CHART_COLORS.orange,
                borderWidth: 1,
                borderRadius: 3,
              },
            ]}
            height={220}
            ariaLabel={`Active calories burned each day over the last ${range} days, averaging ${avgCals ? avgCals.toLocaleString() : "no data"} kcal`}
          />
        </div>
      </div>
      <div className="mt-5">
        <RecentWorkouts count={3} />
      </div>
    </div>
  );
}
