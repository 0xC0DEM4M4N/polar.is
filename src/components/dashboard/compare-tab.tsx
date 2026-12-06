"use client";

import { useMemo } from "react";
import { RadarChart } from "@/components/charts/radar-chart";
import { extractSleep, extractRecharge, extractActivity, getSleepDuration, getSleepScore, getRHR, getHRV, getRechargeScore, getSteps, getCalories, getActiveMinutes } from "@/lib/data-extractors";
import { generateDemoSleep, generateDemoRecharge, generateDemoActivity } from "@/lib/demo-data";
import { getDays, avg, pctDelta } from "@/lib/formatters";
import type { SleepData, RechargeData, ActivityData } from "@/types/polar";

interface CompareTabProps {
  sleep: SleepData | null;
  recharge: RechargeData | null;
  activity: ActivityData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function CompareTab({ sleep, recharge, activity, range, rangeEnd, isDemo }: CompareTabProps) {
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

  const todaySleep = sleepList[sleepList.length - 1] || {};
  const todayRecharge = rechargeList[rechargeList.length - 1] || {};
  const todayAct = activityList[activityList.length - 1] || {};

  const avg7 = computePeriodAvg(sleepList, rechargeList, activityList, 7);
  const avg14 = computePeriodAvg(sleepList, rechargeList, activityList, 14);
  const avg28 = computePeriodAvg(sleepList, rechargeList, activityList, 28);
  const avgAll = computePeriodAvg(sleepList, rechargeList, activityList, 9999);

  const todayValues = {
    steps: getSteps(todayAct),
    cals: getCalories(todayAct),
    activeMin: getActiveMinutes(todayAct),
    sleepHours: getSleepDuration(todaySleep),
    sleepScore: getSleepScore(todaySleep),
    rhr: getRHR(todayRecharge),
    hrv: getHRV(todayRecharge),
    recharge: getRechargeScore(todayRecharge),
  };

  const metrics = [
    { key: "steps", label: "Steps", unit: "", higher: true },
    { key: "cals", label: "Active Calories", unit: " kcal", higher: true },
    { key: "activeMin", label: "Active Time", unit: " min", higher: true },
    { key: "sleepHours", label: "Sleep Duration", unit: " h", higher: true },
    { key: "sleepScore", label: "Sleep Score", unit: "", higher: true },
    { key: "rhr", label: "Resting HR", unit: " bpm", higher: false },
    { key: "hrv", label: "HRV (RMSSD)", unit: " ms", higher: true },
    { key: "recharge", label: "Nightly Recharge", unit: "", higher: true },
  ] as const;

  // Normalize each metric onto a 0-100 scale so they can share one radar —
  // ranges are reversed for metrics where lower is better (e.g. resting HR).
  const RADAR_RANGES: Record<string, [number, number]> = {
    steps: [0, 15000],
    cals: [0, 600],
    activeMin: [0, 120],
    sleepHours: [0, 10],
    sleepScore: [0, 100],
    rhr: [100, 40],
    hrv: [0, 80],
    recharge: [0, 100],
  };
  const normalize = (val: number, key: string) => {
    const [min, max] = RADAR_RANGES[key] || [0, 100];
    return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
  };
  const radarLabels = metrics.map((m) => m.label);
  const radarSeries = [
    { label: "Today", vals: todayValues, borderColor: "#84A80F", backgroundColor: "#84A80F22", borderWidth: 2.5 },
    { label: "7d avg", vals: avg7, borderColor: "#94A3B8", backgroundColor: "#94A3B810", borderWidth: 1.5, borderDash: [4, 4] },
    { label: "14d avg", vals: avg14, borderColor: "#7C8BA1", backgroundColor: "#7C8BA110", borderWidth: 1.5, borderDash: [4, 4] },
    { label: "28d avg", vals: avg28, borderColor: "#64748B", backgroundColor: "#64748B10", borderWidth: 1.5, borderDash: [4, 4] },
    { label: "All avg", vals: avgAll, borderColor: "#A3B1C2", backgroundColor: "#A3B1C210", borderWidth: 1.5, borderDash: [4, 4] },
  ];
  const radarData = radarSeries.map((s) => ({
    label: s.label,
    data: metrics.map((m) => normalize((s.vals as Record<string, number>)[m.key] || 0, m.key)),
    borderColor: s.borderColor,
    backgroundColor: s.backgroundColor,
    borderWidth: s.borderWidth,
    borderDash: s.borderDash,
  }));

  return (
    <div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-3.5">
        <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="text-[10px] tracking-widest uppercase mb-3" style={{ color: "var(--text-muted)" }}>Shape Comparison</div>
          <RadarChart
            labels={radarLabels}
            datasets={radarData}
            height={280}
            showLegend={false}
            ariaLabel={`Shape comparison across ${radarLabels.join(", ")}, comparing today against 7-day, 14-day, 28-day, and all-time averages`}
          />
          <div className="flex flex-wrap gap-2 mt-3 justify-center">
            {radarSeries.map((s) => (
              <span key={s.label} className="text-[10px] flex items-center gap-1" style={{ color: "var(--text-dim)" }}>
                <span className="w-2 h-2 rounded-full" style={{ background: s.borderColor }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {metrics.map((m) => {
          const today = todayValues[m.key] || 0;
          const a7 = avg7[m.key] || 0;
          const a14 = avg14[m.key] || 0;
          const a28 = avg28[m.key] || 0;
          const aAll = avgAll[m.key] || 0;
          const maxVal = Math.max(today, a7, a14, a28, aAll, 1);

          return (
            <div key={m.key} className="rounded-xl p-4" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium" style={{ color: "var(--text)" }}>{m.label}</span>
                <span className="font-numeric text-lg" style={{ color: "var(--text)" }}>
                  {m.key === "sleepHours" ? today.toFixed(1) : today.toLocaleString()}
                  <span className="text-[11px] font-normal" style={{ color: "var(--text-dim)" }}>{m.unit}</span>
                </span>
              </div>
              <div className="space-y-1.5">
                {[
                  { label: "7d avg", val: a7, showDelta: true },
                  { label: "14d avg", val: a14, showDelta: true },
                  { label: "28d avg", val: a28, showDelta: true },
                  { label: "All time", val: aAll, showDelta: false },
                ].map((row) => {
                  const delta = row.showDelta ? pctDelta(row.val, aAll, m.higher) : null;
                  return (
                    <div key={row.label}>
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: "var(--text-muted)" }}>{row.label}</span>
                        <span className="flex items-center gap-1.5">
                          <span style={{ color: "var(--text-dim)" }}>{m.key === "sleepHours" ? row.val.toFixed(1) : Math.round(row.val).toLocaleString()}</span>
                          {delta && Math.abs(delta.pct) >= 1 && (
                            <span style={{ color: delta.pct > 0 === delta.favorable ? "var(--good-text)" : "var(--bad-text)" }}>
                              {delta.pct > 0 ? "↑" : "↓"} {Math.abs(delta.pct).toFixed(0)}%
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full mt-1" style={{ background: "var(--surface-light)" }}>
                        <div className="h-1.5 rounded-full" style={{ width: `${Math.min(100, (row.val / maxVal) * 100)}%`, background: "var(--text-muted)", opacity: 0.5 }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
}

function computePeriodAvg(
  sleepList: ReturnType<typeof extractSleep>,
  rechargeList: ReturnType<typeof extractRecharge>,
  actList: ReturnType<typeof extractActivity>,
  periodDays: number
) {
  const s = sleepList.slice(-periodDays);
  const r = rechargeList.slice(-periodDays);
  const a = actList.slice(-periodDays);

  const avgFn = (arr: number[]) => {
    const v = arr.filter((x) => x != null && !isNaN(x));
    return v.length ? v.reduce((x, y) => x + y, 0) / v.length : 0;
  };

  return {
    steps: Math.round(avgFn(a.map((d) => d.steps || 0))),
    cals: Math.round(avgFn(a.map((d) => getCalories(d)))),
    activeMin: Math.round(avgFn(a.map((d) => getActiveMinutes(d)))),
    sleepHours: +(avgFn(s.map((d) => getSleepDuration(d)))).toFixed(1),
    sleepScore: Math.round(avgFn(s.map((d) => getSleepScore(d)))),
    rhr: Math.round(avgFn(r.map((d) => getRHR(d)))),
    hrv: Math.round(avgFn(r.map((d) => getHRV(d)))),
    recharge: Math.round(avgFn(r.map((d) => getRechargeScore(d)))),
  };
}
