"use client";

import { useMemo } from "react";
import { StatCard } from "@/components/ui/stat-card";
import { Gauge } from "@/components/ui/gauge";
import { NoDataBanner } from "@/components/ui/no-data-banner";
import { LineChart } from "@/components/charts/line-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { extractSleep, extractRecharge, extractActivity, getSleepScore, getRHR, getHRV, getSteps, getCardioLoadScore, getReadiness } from "@/lib/data-extractors";
import { generateDemoSleep, generateDemoRecharge, generateDemoActivity } from "@/lib/demo-data";
import { getDays } from "@/lib/formatters";
import { CHART_COLORS } from "@/lib/colors";
import type { SleepData, RechargeData, ActivityData, CardioLoadData } from "@/types/polar";

interface InsightsTabProps {
  sleep: SleepData | null;
  recharge: RechargeData | null;
  activity: ActivityData | null;
  cardioLoad: CardioLoadData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function InsightsTab({ sleep, recharge, activity, cardioLoad, range, rangeEnd, isDemo }: InsightsTabProps) {
  const days = getDays(range, rangeEnd);

  const sleepList = useMemo(() => {
    const raw = isDemo ? { nights: generateDemoSleep(range, rangeEnd) } : sleep;
    return extractSleep(raw, days);
  }, [sleep, range, isDemo, days]);

  const rechargeList = useMemo(() => {
    const raw = isDemo ? { recharges: generateDemoRecharge(range, rangeEnd) } : recharge;
    return extractRecharge(raw, days);
  }, [recharge, range, isDemo, days]);

  const activityList = useMemo(() => {
    const raw = isDemo ? { activities: generateDemoActivity(range, rangeEnd) } : activity;
    return extractActivity(raw, days);
  }, [activity, range, isDemo, days]);

  const lastSleep = sleepList[sleepList.length - 1];
  const lastRecharge = rechargeList[rechargeList.length - 1];

  const sleepScore = lastSleep ? getSleepScore(lastSleep) : 0;
  const hrv = lastRecharge ? getHRV(lastRecharge) : 0;
  const rhr = lastRecharge ? getRHR(lastRecharge) : 0;

  const hrvTrend = rechargeList.map((r) => getHRV(r)).filter((v) => v > 0);
  const hrvAvg = hrvTrend.length ? hrvTrend.reduce((a, b) => a + b, 0) / hrvTrend.length : 0;
  const loadScore = getCardioLoadScore(cardioLoad);
  const readiness = getReadiness({ sleepScore, hrv, hrvAvg, rhr, loadScore });

  const labels = days.map((d) => new Date(d).toLocaleDateString(undefined, { weekday: "short" }));

  // Training load, as a load proxy (steps/100), with a cumulative running total.
  const loadData = activityList.map((a) => {
    const steps = getSteps(a);
    return steps ? Math.round(steps / 100) : null;
  });
  const loadCumulative: number[] = [];
  loadData.reduce((sum: number, v) => {
    const next = sum + (v || 0);
    loadCumulative.push(next);
    return next;
  }, 0);

  const loadWaterfallDatasets = [
    {
      type: "bar" as const,
      label: "Daily Load",
      data: loadData,
      backgroundColor: `${CHART_COLORS.blue}30`,
      borderColor: CHART_COLORS.blue,
      borderWidth: 1.5,
      borderRadius: 3,
    },
    {
      type: "line" as const,
      label: "Cumulative",
      data: loadCumulative,
      borderColor: CHART_COLORS.mint,
      backgroundColor: "transparent",
      borderWidth: 2,
      pointRadius: 3,
      tension: 0.3,
    },
  ];

  const hasRealData = isDemo || sleepList.some((s) => getSleepScore(s)) || rechargeList.some((r) => getHRV(r) || getRHR(r)) || activityList.some((a) => getSteps(a));

  return (
    <div>
      {!hasRealData && (
        <NoDataBanner
          title="No data found for this period"
          message={
            <>
              Your Polar account doesn&rsquo;t have sleep, recovery, or activity data for the selected dates.{" "}
              <strong style={{ color: "var(--text)" }}>Sync your watch with the Polar Flow app</strong> — open the app
              on your phone, pull down to refresh, and wait for the sync to complete. Sleep and recovery data only
              appears after you wear your device to bed.
            </>
          }
        />
      )}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5">
        <div className="rounded-xl p-5 text-center" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <h2 className="font-display text-sm font-bold mb-2" style={{ color: "var(--text)" }}>Readiness</h2>
          <Gauge value={readiness} max={100} />
          <div className="text-[10px] tracking-wider" style={{ color: "var(--text-muted)" }}>READINESS SCORE</div>
          <div className="text-xs mt-2" style={{ color: "var(--text-dim)" }}>
            {readiness >= 80 ? "Ready to train" : readiness >= 60 ? "Moderate readiness" : "Take it easy"}
          </div>
        </div>
        <div className="lg:col-span-2 rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <h2 className="font-display text-sm font-bold mb-4" style={{ color: "var(--text)" }}>Recovery Debt</h2>
          <BarChart
            labels={labels}
            datasets={[
              {
                label: "Load",
                data: activityList.map((a) => getSteps(a) / 100),
                backgroundColor: `${CHART_COLORS.red}40`,
                borderColor: CHART_COLORS.red,
                borderWidth: 1,
                borderRadius: 3,
              },
              {
                label: "Recovery",
                data: rechargeList.map((r) => getHRV(r) || 0),
                backgroundColor: `${CHART_COLORS.mint}40`,
                borderColor: CHART_COLORS.mint,
                borderWidth: 1,
                borderRadius: 3,
              },
            ]}
            height={200}
            ariaLabel={`Training load versus recovery over the last ${range} days, comparing daily load against HRV-based recovery`}
          />
        </div>
      </div>
      <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <h2 className="font-display text-sm font-bold mb-4" style={{ color: "var(--text)" }}>HRV vs. your baseline</h2>
          <div className="text-[11px] mt-0.5 mb-2" style={{ color: "var(--text-muted)" }}>Shaded normal zone ±10% of 7-day average</div>
          <LineChart
            labels={labels}
            datasets={[
              {
                label: "HRV",
                data: rechargeList.map((r) => getHRV(r) || null),
                borderColor: CHART_COLORS.mint,
                backgroundColor: "transparent",
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 2,
              },
              {
                label: "Baseline",
                data: labels.map(() => hrvAvg || null),
                borderColor: CHART_COLORS.orange,
                borderWidth: 1.5,
                borderDash: [6, 4],
                pointRadius: 0,
                fill: false,
              },
              {
                label: "Upper",
                data: labels.map(() => (hrvAvg ? hrvAvg * 1.1 : null)),
                borderColor: "transparent",
                pointRadius: 0,
                fill: "+1",
                backgroundColor: "rgba(93,202,165,0.1)",
              },
              {
                label: "Lower",
                data: labels.map(() => (hrvAvg ? hrvAvg * 0.9 : null)),
                borderColor: "transparent",
                pointRadius: 0,
                fill: false,
                backgroundColor: "transparent",
              },
            ]}
            height={200}
            ariaLabel={`Heart rate variability over the last ${range} days against a baseline zone of ${hrvAvg ? `${(hrvAvg * 0.9).toFixed(0)} to ${(hrvAvg * 1.1).toFixed(0)} milliseconds` : "no data"}`}
          />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5 mt-3.5">
        <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Zone Distribution</h2>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Weekly HR zones</div>
          </div>
          <div className="h-[220px] flex flex-col items-center justify-center text-center gap-1 px-4" style={{ color: "var(--text-muted)" }}>
            <span className="text-sm">Not available yet</span>
            <span className="text-[11px] leading-relaxed">
              Needs a full week of continuous heart-rate samples, which isn&rsquo;t fetched today — only a single day at a time.
            </span>
          </div>
        </div>
        <div className="lg:col-span-2 rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Fitness Fingerprint</h2>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>4-week vs previous 4-week comparison</div>
          </div>
          <div className="h-[220px] flex flex-col items-center justify-center text-center gap-1 px-4" style={{ color: "var(--text-muted)" }}>
            <span className="text-sm">Not available yet</span>
            <span className="text-[11px] leading-relaxed">
              VO2max and pace/speed need per-exercise route data that isn&rsquo;t fetched yet — coming with the Routes feature.
            </span>
          </div>
        </div>
      </div>
      <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <div className="mb-4">
          <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Training Load Waterfall</h2>
          <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Daily load with cumulative trend</div>
        </div>
        <LineChart
          labels={labels}
          datasets={loadWaterfallDatasets}
          height={200}
          ariaLabel={`Daily training load with cumulative trend over the last ${range} days, ending at ${loadCumulative.length ? loadCumulative[loadCumulative.length - 1] : "no data"}`}
        />
      </div>
    </div>
  );
}
