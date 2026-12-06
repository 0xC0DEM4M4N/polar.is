"use client";

import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Heart, Footprints, Moon, BedDouble } from "lucide-react";
import { StatCard } from "@/components/ui/stat-card";
import { TodayChart } from "@/components/charts/today-chart";
import {
  extractSleep,
  extractActivity,
  getSleepDuration,
  getSteps,
  getHeartRateDays,
  getHeartRateSamples,
  getHRSampleValue,
  getHRSampleDate,
  getActivitySamplesDays,
} from "@/lib/data-extractors";
import { generateDemoSleep, generateDemoActivity, generateDemoHRDay } from "@/lib/demo-data";
import { fmtHours, decToHHMM, pctDelta } from "@/lib/formatters";
import { CHART_COLORS } from "@/lib/colors";
import type { SleepData, ActivityData, HeartRateData, ActivitySamplesData } from "@/types/polar";

interface TodayTabProps {
  sleep: SleepData | null;
  activity: ActivityData | null;
  heartRate: HeartRateData | null;
  activitySamples: ActivitySamplesData | null;
  isDemo: boolean;
}

export function TodayTab({ sleep, activity, heartRate, activitySamples, isDemo }: TodayTabProps) {
  const t = useTranslations("dashboard");
  const [todayDate, setTodayDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [layers, setLayers] = useState({ hr: true, steps: true, sleep: true, inactive: false });

  const today = new Date().toISOString().split("T")[0];

  function prevDay() {
    const d = new Date(todayDate + "T12:00:00");
    d.setDate(d.getDate() - 1);
    setTodayDate(d.toISOString().split("T")[0]);
  }

  function nextDay() {
    const d = new Date(todayDate + "T12:00:00");
    d.setDate(d.getDate() + 1);
    const max = new Date().toISOString().split("T")[0];
    const next = d.toISOString().split("T")[0];
    setTodayDate(next > max ? max : next);
  }

  function resetDay() {
    setTodayDate(today);
  }

  const fmtDate = useMemo(() => {
    const d = new Date(todayDate + "T12:00:00");
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (todayDate === today) return { main: "Today", sub: d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) };
    if (todayDate === yesterday.toISOString().split("T")[0]) return { main: "Yesterday", sub: d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" }) };
    return { main: d.toLocaleDateString(undefined, { weekday: "long" }), sub: d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) };
  }, [todayDate, today]);

  // Generate demo or use real data
  const demoSleep = useMemo(() => generateDemoSleep(7), []);
  const demoActivity = useMemo(() => generateDemoActivity(7), []);
  const demoHR = useMemo(() => generateDemoHRDay(todayDate), [todayDate]);

  const sleepList = isDemo ? { nights: demoSleep } : sleep;
  const actList = isDemo ? { activities: demoActivity } : activity;

  const allNights = extractSleep(sleepList, [todayDate]);
  const night = allNights[0];
  const sleepHours = night ? getSleepDuration(night) : 0;

  // The 24-hour chart shades the hours spent asleep. A night can straddle
  // midnight either way relative to `todayDate`: one that ended this morning
  // (fell asleep yesterday) and one that starts this evening (still going at
  // midnight) are two separate windows, not necessarily the same night.
  const sleepWindow = useMemo(() => {
    const nights = sleepList?.nights ?? [];
    let morningEnd: number | null = null;
    let eveningStart: number | null = null;

    const morningNight = nights.find((n) => {
      const e = n.sleep_end_time || n.end_time || n["sleep-end-time"];
      return e && e.split("T")[0] === todayDate;
    });
    if (morningNight) {
      const et = new Date(morningNight.sleep_end_time || morningNight.end_time || morningNight["sleep-end-time"] || "");
      if (!isNaN(et.getTime())) morningEnd = et.getHours() + et.getMinutes() / 60;
    }

    const eveningNight = nights.find((n) => {
      const s = n.sleep_start_time || n.start_time || n["sleep-start-time"];
      return s && s.split("T")[0] === todayDate;
    });
    if (eveningNight) {
      const st = new Date(eveningNight.sleep_start_time || eveningNight.start_time || eveningNight["sleep-start-time"] || "");
      if (!isNaN(st.getTime())) eveningStart = st.getHours() + st.getMinutes() / 60;
    }

    return { morningEnd, eveningStart };
  }, [sleepList, todayDate]);

  const allActs = extractActivity(actList, [todayDate]);
  const act = allActs[0];
  const totalSteps = act ? getSteps(act) : 0;

  const yesterdayDate = useMemo(() => {
    const d = new Date(todayDate + "T12:00:00");
    d.setDate(d.getDate() - 1);
    return d.toISOString().split("T")[0];
  }, [todayDate]);

  const yesterdayNight = extractSleep(sleepList, [yesterdayDate])[0];
  const yesterdaySleepHours = yesterdayNight ? getSleepDuration(yesterdayNight) : 0;
  const yesterdayAct = extractActivity(actList, [yesterdayDate])[0];
  const yesterdaySteps = yesterdayAct ? getSteps(yesterdayAct) : 0;

  const stepsDelta = totalSteps ? pctDelta(totalSteps, yesterdaySteps, true) : null;
  const sleepDelta = sleepHours ? pctDelta(sleepHours, yesterdaySleepHours, true) : null;
  // Active minutes is derived directly from steps (steps * 0.008), so its
  // delta is mathematically the same comparison, not a fabricated one.
  const activeDelta = totalSteps ? pctDelta(Math.round(totalSteps * 0.008), Math.round(yesterdaySteps * 0.008), true) : null;

  // Build hourly data
  const hours = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, "0")}:00`);

  // Demo HR hourly
  const computeHrByHour = useMemo(() => {
    return (date: string) => {
      if (isDemo) {
        return hours.map((_, h) => {
          if (h >= 23 || h <= 6) return 52 + Math.round(Math.random() * 6);
          if (h >= 7 && h <= 9) return 75 + Math.round(Math.random() * 15);
          if (h >= 12 && h <= 13) return 68 + Math.round(Math.random() * 10);
          if (h >= 17 && h <= 19) return 85 + Math.round(Math.random() * 25);
          return 60 + Math.round(Math.random() * 12);
        });
      }
      const day = getHeartRateDays(heartRate).find((d) => d.date === date);
      const samples = getHeartRateSamples(day);
      if (!samples.length) return new Array(24).fill(null);
      const buckets: number[][] = Array.from({ length: 24 }, () => []);
      samples.forEach((s) => {
        const dt = getHRSampleDate(day, s);
        if (!isNaN(dt.getTime())) {
          buckets[dt.getHours()].push(getHRSampleValue(s));
        }
      });
      return buckets.map((vals) => (vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDemo, heartRate]);

  const hrByHour = useMemo(() => computeHrByHour(todayDate), [computeHrByHour, todayDate]);
  const yesterdayHrByHour = useMemo(() => computeHrByHour(yesterdayDate), [computeHrByHour, yesterdayDate]);

  // Demo steps hourly
  const stepsByHour = useMemo(() => {
    if (isDemo) {
      const weights = [0.5,0.3,0.2,0.2,0.5,1.5,3,4,3.5,3,2.5,2.5,2.5,2.5,2.5,3,3.5,4,3.5,3,2.5,2,1.5,1];
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      const isWeekend = new Date(todayDate).getDay() === 0 || new Date(todayDate).getDay() === 6;
      const ts = isWeekend ? 14500 : 8200;
      return weights.map((w) => Math.round(ts * (w / totalWeight)));
    }
    const day = getActivitySamplesDays(activitySamples).find((d) => d.date === todayDate);
    const stepSamples = day?.steps?.samples || [];
    if (!stepSamples.length) return new Array(24).fill(null);
    const buckets = new Array(24).fill(0);
    let anySample = false;
    stepSamples.forEach((s) => {
      const dt = new Date(s.timestamp || s.time || "");
      if (!isNaN(dt.getTime()) && s.steps != null) {
        buckets[dt.getHours()] += s.steps;
        anySample = true;
      }
    });
    return anySample ? buckets : new Array(24).fill(null);
  }, [isDemo, activitySamples, todayDate]);

  const hrVals = hrByHour.filter((v): v is number => v != null);
  const avgHR = hrVals.length ? Math.round(hrVals.reduce((a, b) => a + b, 0) / hrVals.length) : 0;

  const yesterdayHrVals = yesterdayHrByHour.filter((v): v is number => v != null);
  const yesterdayAvgHR = yesterdayHrVals.length
    ? Math.round(yesterdayHrVals.reduce((a, b) => a + b, 0) / yesterdayHrVals.length)
    : 0;
  // Lower average daily HR isn't universally "better" the way resting HR is,
  // but a lower day-average generally tracks a lighter-effort day, so it's
  // treated the same direction as the other deltas here for consistency.
  const avgHrDelta = avgHR ? pctDelta(avgHR, yesterdayAvgHR, false) : null;

  return (
    <div>
      {/* Date Carousel */}
      <div className="flex items-center justify-center gap-4 mb-5">
        <button onClick={prevDay} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-dim)" }}>←</button>
        <div className="text-center">
          <div className="font-display text-lg font-bold" style={{ color: "var(--text)" }}>{fmtDate.main}</div>
          <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>{fmtDate.sub}</div>
        </div>
        <button onClick={nextDay} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-all" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text-dim)" }}>→</button>
        <button onClick={resetDay} className="text-xs rounded-lg px-3 py-1.5 transition-all cursor-pointer ml-2" style={{ color: "var(--text-dim)", border: "1px solid var(--border)", background: "transparent" }}>Today</button>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-4">
        <StatCard label="Steps" value={totalSteps ? totalSteps.toLocaleString() : "—"} delta={stepsDelta} />
        <StatCard label="Avg HR" value={avgHR || "—"} unit="bpm" color={CHART_COLORS.red} delta={avgHrDelta} />
        <StatCard label="Last Night" value={sleepHours ? fmtHours(sleepHours) : "—"} color={CHART_COLORS.purple} delta={sleepDelta} />
        <StatCard label="Active" value={totalSteps ? Math.round(totalSteps * 0.008) : "—"} unit="min" color={CHART_COLORS.orange} delta={activeDelta} />
      </div>

      {/* 24hr Chart */}
      <div className="rounded-xl p-5 mb-4" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>24-Hour View</h2>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Heart rate, steps, sleep — toggle layers below</div>
          </div>
        </div>
        <div className="h-[320px]">
          {layers.hr || layers.steps ? (
            <TodayChart
              labels={hours}
              hrData={hrByHour}
              stepsData={stepsByHour}
              showHr={layers.hr}
              showSteps={layers.steps}
              showSleep={layers.sleep}
              sleepMorningEnd={sleepWindow.morningEnd}
              sleepEveningStart={sleepWindow.eveningStart}
              height={320}
              ariaLabel={`24-hour view for ${fmtDate.main}: ${[
                layers.hr && `heart rate averaging ${avgHR || "no data"} bpm`,
                layers.steps && `${totalSteps ? totalSteps.toLocaleString() : "no"} steps`,
                layers.sleep && (sleepHours ? `${fmtHours(sleepHours)} of sleep` : "no sleep data"),
              ].filter(Boolean).join(", ")}`}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-sm" style={{ color: "var(--text-muted)" }}>Toggle a layer to view data</div>
          )}
        </div>
        <div className="flex gap-2 mt-4 flex-wrap justify-center">
          {(["hr", "steps", "sleep", "inactive"] as const).map((layer) => (
            <button
              key={layer}
              onClick={() => setLayers((l) => ({ ...l, [layer]: !l[layer] }))}
              className="text-[11px] rounded-full px-3 py-1.5 transition-all cursor-pointer inline-flex items-center gap-1.5"
              style={{
                opacity: layers[layer] ? 1 : 0.4,
                background:
                  layer === "hr" ? "rgba(232,48,74,0.12)" :
                  layer === "steps" ? "rgba(55,138,221,0.12)" :
                  layer === "sleep" ? "rgba(167,139,250,0.12)" :
                  "rgba(100,116,139,0.12)",
                color:
                  layer === "hr" ? CHART_COLORS.red :
                  layer === "steps" ? CHART_COLORS.blue :
                  layer === "sleep" ? CHART_COLORS.purple :
                  "#64748b",
                border: `1px solid ${
                  layer === "hr" ? "rgba(232,48,74,0.3)" :
                  layer === "steps" ? "rgba(55,138,221,0.3)" :
                  layer === "sleep" ? "rgba(167,139,250,0.3)" :
                  "rgba(100,116,139,0.3)"
                }`,
              }}
            >
              {layer === "hr" && (<><Heart size={12} /> Heart Rate</>)}
              {layer === "steps" && (<><Footprints size={12} /> Steps</>)}
              {layer === "sleep" && (<><Moon size={12} /> Sleep</>)}
              {layer === "inactive" && (<><BedDouble size={12} /> Inactive</>)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
