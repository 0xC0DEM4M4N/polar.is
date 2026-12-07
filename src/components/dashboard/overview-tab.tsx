"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, Footprints, HeartPulse, Medal, Moon, Flame } from "lucide-react";
import { NoDataBanner } from "@/components/ui/no-data-banner";
import { RecentWorkouts } from "@/components/workouts/recent-workouts";
import { GoalCard } from "@/components/goals/goal-card";
import { TodayAdvice } from "@/components/form/today-advice";
import { useAuth } from "@/components/providers/auth-provider";
import { useWeeklyDigest } from "@/components/dashboard/weekly-digest";
import { getSection, sectionHref, type SectionId } from "@/components/dashboard/nav-config";
import { Link } from "@/lib/i18n/navigation";
import { METRIC_COLORS } from "@/lib/metric-colors";
import {
  extractSleep,
  extractRecharge,
  extractActivity,
  getSleepDuration,
  getSleepScore,
  getRHR,
  getHRV,
  getSteps,
  getDays,
  getCardioLoadScore,
  getReadiness,
} from "@/lib/data-extractors";
import { generateDemoSleep, generateDemoRecharge, generateDemoActivity } from "@/lib/demo-data";
import { avg, weekOverWeekDelta, type Delta } from "@/lib/formatters";
import { computeHighlights, hrvVsAverage, lastSevenDaysSteps, readinessBand, type Highlight } from "@/lib/briefing";
import type { SleepData, RechargeData, ActivityData, CardioLoadData } from "@/types/polar";

interface OverviewTabProps {
  sleep: SleepData | null;
  recharge: RechargeData | null;
  activity: ActivityData | null;
  cardioLoad: CardioLoadData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
  onNavigate: (id: SectionId) => void;
}

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/**
 * Overview as a morning briefing: what your body says today and what to
 * do about it, then the week's story, highlights, and a way into each
 * metric. The detailed charts live on the metric pages.
 */
export function OverviewTab({ sleep, recharge, activity, cardioLoad, range, rangeEnd, isDemo, onNavigate }: OverviewTabProps) {
  const t = useTranslations("dashboard.briefing");
  const format = useFormatter();

  // Memoized so the lists below don't treat every render as fresh input:
  // demo mode would otherwise re-roll random data on unrelated re-renders.
  const days = useMemo(() => getDays(range, rangeEnd), [range, rangeEnd]);
  const sleepList = useMemo(
    () => extractSleep(isDemo ? { nights: generateDemoSleep(range, rangeEnd) } : sleep, days),
    [sleep, range, rangeEnd, isDemo, days]
  );
  const rechargeList = useMemo(
    () => extractRecharge(isDemo ? { recharges: generateDemoRecharge(range, rangeEnd) } : recharge, days),
    [recharge, range, rangeEnd, isDemo, days]
  );
  const activityList = useMemo(
    () => extractActivity(isDemo ? { activities: generateDemoActivity(range, rangeEnd) } : activity, days),
    [activity, range, rangeEnd, isDemo, days]
  );

  const lastSleep = sleepList[sleepList.length - 1];
  const lastRecharge = rechargeList[rechargeList.length - 1];

  const rhr = lastRecharge ? getRHR(lastRecharge) : 0;
  const hrv = lastRecharge ? getHRV(lastRecharge) : 0;
  const sleepHours = lastSleep ? getSleepDuration(lastSleep) : 0;

  const rhrTrend = rechargeList.map((r) => getRHR(r)).filter((v) => v > 0);
  const hrvTrend = rechargeList.map((r) => getHRV(r)).filter((v) => v > 0);
  const stepsTrend = activityList.map((a) => getSteps(a)).filter((v) => v > 0);
  const sleepTrend = sleepList.map((s) => getSleepDuration(s)).filter((v) => v > 0);
  const hrvAvg = avg(hrvTrend);

  // Same formula Insights uses, so "See why" lands on the same number.
  const readiness = getReadiness({
    sleepScore: lastSleep ? getSleepScore(lastSleep) : 0,
    hrv,
    hrvAvg,
    rhr,
    loadScore: getCardioLoadScore(cardioLoad),
  });
  const band = readinessBand(readiness);
  const hrvPct = hrvVsAverage(hrv, hrvAvg);

  const highlights = useMemo(() => computeHighlights(sleepList, rechargeList, activityList), [sleepList, rechargeList, activityList]);
  const digest = useWeeklyDigest({ days, rechargeList, sleepList, activityList });
  const week = lastSevenDaysSteps(activityList);
  const weekMax = Math.max(1, ...week.map((d) => d.steps));

  const hasAnyData = isDemo || sleepTrend.length > 0 || hrvTrend.length > 0 || rhrTrend.length > 0 || stepsTrend.length > 0;

  const fmtDuration = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;
  const fmtDay = (iso: string) => (iso ? format.dateTime(new Date(iso + "T12:00:00"), { weekday: "long", day: "numeric", month: "short" }) : "");


  return (
    <div className="space-y-5">
      {!hasAnyData && (
        <NoDataBanner
          title="No data found for today"
          message={
            <>
              Your Polar account doesn&rsquo;t have data for the selected period.{" "}
              <strong style={{ color: "var(--text)" }}>Sync your watch with the Polar Flow app</strong>: open the app
              on your phone, pull down to refresh, and wait for the sync to finish. Sleep and recovery data only
              appears after you wear your device to bed.
            </>
          }
        />
      )}

      {/* Readiness: the one thing to know this morning */}
      <section aria-labelledby="readiness-title" className="hero-card rounded-3xl p-6 sm:p-7 flex flex-wrap gap-7 items-center">
        <div className="relative flex-[1_1_320px] min-w-0">
          <h2 id="readiness-title" className="eyebrow" style={{ color: "#c6f432" }}>{t("readiness")}</h2>
          <div className="flex items-baseline gap-4 flex-wrap mt-1">
            <span className="font-numeric text-[88px] sm:text-[104px] leading-[0.95]">{readiness}</span>
            <span className="font-display text-[26px] sm:text-[28px]">{t(`band.${band}`)}</span>
          </div>
          <p className="mt-3.5 text-[16px] sm:text-[17px] leading-relaxed max-w-[46ch]" style={{ color: "rgba(255,255,255,0.84)" }}>
            {hrvPct != null && (
              <>
                {hrvPct === 0
                  ? t("hrvSame", { days: hrvTrend.length })
                  : t("hrvVsAvg", { pct: Math.abs(hrvPct), direction: hrvPct > 0 ? "above" : "below", days: hrvTrend.length })}{" "}
              </>
            )}
            {sleepHours > 0 && <>{t("slept", { hours: Math.floor(sleepHours), minutes: Math.round((sleepHours % 1) * 60) })} </>}
            {t(`advice.${band}`)}
          </p>
          <div className="flex gap-2.5 mt-5 flex-wrap">
            <button
              type="button"
              onClick={() => onNavigate("recovery")}
              className="press inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full text-[15px] font-bold cursor-pointer"
              style={{ background: "#c6f432", color: "#16202a" }}
            >
              {t("seeWhy")} <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("today")}
              className="press inline-flex items-center min-h-[44px] px-5 rounded-full text-[15px] font-semibold cursor-pointer bg-transparent"
              style={{ color: "#ffffff", border: "1px solid rgba(255,255,255,0.28)" }}
            >
              {t("todayTimeline")}
            </button>
          </div>
        </div>
        <ul className="relative flex-[1_1_260px] grid gap-2.5 list-none p-0 m-0">
          <Vital label={t("vitals.sleep")} value={sleepHours ? fmtDuration(sleepHours) : "—"} unit="h" color={METRIC_COLORS.sleep} delta={weekOverWeekDelta(sleepTrend, true)} trend={sleepTrend} />
          <Vital label={t("vitals.hrv")} value={hrv || "—"} unit="ms" color={METRIC_COLORS.recovery} delta={weekOverWeekDelta(hrvTrend, true)} trend={hrvTrend} />
          <Vital label={t("vitals.rhr")} value={rhr || "—"} unit="bpm" color={METRIC_COLORS.heartRate} delta={weekOverWeekDelta(rhrTrend, false)} trend={rhrTrend} />
        </ul>
      </section>

      <TodayAdvice />

      <GoalCard />

      {/* A way into each metric page — moved above the week/highlights story
          so the per-metric trend strips are visible without scrolling on a
          typical laptop viewport, not just after scrolling past the hero. */}
      <section aria-labelledby="mx-title">
        <h2 id="mx-title" className="font-display text-[20px] mb-3" style={{ color: "var(--text)" }}>{t("metrics.title")}</h2>
        <div className="grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
          <MetricLink id="sleep" value={sleepTrend.length ? avg(sleepTrend).toFixed(1) : "—"} unit={t("metrics.sleepUnit")} values={sleepTrend} />
          <MetricLink id="heartRate" value={rhrTrend.length ? Math.round(avg(rhrTrend)) : "—"} unit={t("metrics.heartRateUnit")} values={rhrTrend} />
          <MetricLink id="recovery" value={hrvTrend.length ? Math.round(avg(hrvTrend)) : "—"} unit={t("metrics.recoveryUnit")} values={hrvTrend} />
          <MetricLink
            id="activity"
            value={stepsTrend.length ? `${(avg(stepsTrend) / 1000).toFixed(1)}k` : "—"}
            unit={t("metrics.activityUnit")}
            values={stepsTrend}
          />
        </div>
      </section>

      <div className="grid gap-5 grid-cols-[repeat(auto-fit,minmax(300px,1fr))]">
        {/* The week, told as a story */}
        <section aria-labelledby="week-title" className="rounded-3xl p-6" style={card}>
          <h2 id="week-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("week.title")}</h2>
          <p className="mt-2.5 mb-4 text-[15px] leading-relaxed" style={{ color: "var(--text-dim)" }} aria-live="polite">
            {digest.text ?? t("week.empty")}
          </p>
          {week.length > 0 && (
            <div
              role="img"
              aria-label={t("week.stripLabel", { list: week.map((d) => `${fmtDay(d.date)}: ${d.steps.toLocaleString()}`).join(", ") })}
              className="grid gap-2 items-end h-24"
              style={{ gridTemplateColumns: `repeat(${week.length}, minmax(0, 1fr))` }}
            >
              {week.map((d) => (
                <div key={d.date} aria-hidden="true" className="flex flex-col items-center justify-end gap-1.5 h-full">
                  <div className="w-full rounded-md" style={{ background: METRIC_COLORS.activity, height: `${Math.max(4, (d.steps / weekMax) * 100)}%` }} />
                  <span className="text-[11px] font-semibold" style={{ color: "var(--text-muted)" }}>
                    {d.date ? format.dateTime(new Date(d.date + "T12:00:00"), { weekday: "narrow" }) : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Personal bests and streaks, worked out from the data */}
        <section aria-labelledby="hl-title" className="rounded-3xl p-6" style={card}>
          <h2 id="hl-title" className="font-display text-[20px] mb-3.5" style={{ color: "var(--text)" }}>{t("highlights.title")}</h2>
          {highlights.length === 0 ? (
            <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("highlights.empty")}</p>
          ) : (
            <ul className="grid gap-2.5 list-none p-0 m-0">
              {highlights.map((h) => (
                <HighlightRow key={h.kind} h={h} fmtDay={fmtDay} />
              ))}
            </ul>
          )}
        </section>
      </div>

      <RecentWorkouts />
    </div>
  );
}

function Vital({ label, value, unit, color, delta, trend }: { label: string; value: string | number; unit: string; color: string; delta: Delta | null; trend: number[] }) {
  const hasDelta = !!delta && Math.abs(delta.pct) >= 1;
  const good = delta ? delta.pct > 0 === delta.favorable : true;
  const recentTrend = trend.slice(-5);
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5 rounded-2xl" style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)" }}>
      <span aria-hidden="true" className="w-2.5 h-9 rounded-full shrink-0" style={{ background: color }} />
      <div className="flex-1 min-w-0">
        <div className="text-[13px]" style={{ color: "rgba(255,255,255,0.76)" }}>{label}</div>
        <div className="font-numeric text-[26px] leading-tight">
          {value}{" "}
          <span className="text-[13px] font-medium not-italic" style={{ color: "rgba(255,255,255,0.76)", fontStretch: "100%" }}>{unit}</span>
        </div>
      </div>
      {recentTrend.length >= 2 && <VitalTrend values={recentTrend} color={color} />}
      {/* Fixed-width slot, always rendered (never blank) — a missing or
          sub-threshold delta reads as "flat", not as an empty gap, and
          keeps the sparkline's position consistent across rows. */}
      <span
        className="text-[13px] font-bold text-right shrink-0 min-w-[42px]"
        style={{ color: hasDelta ? (good ? "#c6f432" : "#ff8fa3") : "rgba(255,255,255,0.5)" }}
      >
        {hasDelta ? (
          <>
            {delta!.pct > 0 ? "+" : "−"}
            {Math.abs(delta!.pct).toFixed(0)}%
            <span className="sr-only"> {delta!.label}</span>
          </>
        ) : (
          <>
            <span aria-hidden="true">→</span>
            <span className="sr-only"> no change</span>
          </>
        )}
      </span>
    </li>
  );
}

/** Last-5-day shape behind each vital — so the number and its delta badge
    read as part of a trend instead of sitting in isolation. Purely visual
    (aria-hidden): the value and delta above already carry the meaning for
    screen readers. */
function VitalTrend({ values, color }: { values: number[]; color: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 64},${28 - ((v - min) / span) * 24}`)
    .join(" ");
  return (
    <svg viewBox="0 0 64 32" preserveAspectRatio="none" className="w-14 sm:w-16 h-8 shrink-0" aria-hidden="true">
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity="0.9"
      />
    </svg>
  );
}

const HIGHLIGHT_STYLE: Record<Highlight["kind"], { color: string; Icon: typeof Medal }> = {
  hrvBestRecent: { color: METRIC_COLORS.recovery, Icon: Medal },
  hrvBest: { color: METRIC_COLORS.recovery, Icon: Medal },
  sleepStreak: { color: METRIC_COLORS.sleep, Icon: Flame },
  sleepNights: { color: METRIC_COLORS.sleep, Icon: Moon },
  stepsBest: { color: METRIC_COLORS.activity, Icon: Footprints },
  rhrLow: { color: METRIC_COLORS.heartRate, Icon: HeartPulse },
};

function HighlightRow({ h, fmtDay }: { h: Highlight; fmtDay: (iso: string) => string }) {
  const t = useTranslations("dashboard.briefing.highlights");
  const { color, Icon } = HIGHLIGHT_STYLE[h.kind];
  const values: Record<string, string | number> = { ...h };
  if ("date" in h) values.date = fmtDay(h.date);
  if (h.kind === "stepsBest") values.value = h.value.toLocaleString();

  return (
    <li className="flex items-center gap-3.5 p-3 rounded-2xl" style={{ background: "var(--surface-light)" }}>
      <span aria-hidden="true" className="w-11 h-11 rounded-[14px] shrink-0 flex items-center justify-center text-white" style={{ background: color }}>
        <Icon size={20} strokeWidth={2.2} />
      </span>
      <div className="min-w-0">
        <div className="text-[15px] font-bold" style={{ color: "var(--text)" }}>{t(`${h.kind}.title`, values)}</div>
        <div className="text-[13px] mt-0.5" style={{ color: "var(--text-dim)" }}>{t(`${h.kind}.sub`, values)}</div>
      </div>
    </li>
  );
}

function MetricLink({ id, value, unit, values }: { id: "sleep" | "heartRate" | "recovery" | "activity"; value: string | number; unit: string; values: number[] }) {
  const t = useTranslations("dashboard.sections");
  const color = METRIC_COLORS[id];
  return (
    <Link href={sectionHref(getSection(id))} className="card-hover block rounded-[20px] p-[18px] no-underline" style={{ ...card, color: "var(--text)" }}>
      <span className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-[14px] font-bold">
          <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: color }} />
          {t(`${id}.label`)}
        </span>
        <ArrowRight size={16} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
      </span>
      <span className="block font-numeric text-[32px] mt-2.5">
        {value}{" "}
        <span className="text-[13px] font-medium not-italic" style={{ color: "var(--text-dim)", fontStretch: "100%" }}>{unit}</span>
      </span>
      <Sparkline values={values} color={color} />
    </Link>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <span className="block h-10 mt-2" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 160},${36 - ((v - min) / span) * 32}`).join(" ");
  return (
    <svg viewBox="0 0 160 40" preserveAspectRatio="none" className="block w-full h-10 mt-2" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Overview's page heading: today's date and a greeting, in place of a plain title. */
export function OverviewHeading() {
  const t = useTranslations("dashboard.briefing");
  const format = useFormatter();
  const { profile } = useAuth();
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const firstName = (profile?.name || "").split(" ")[0];
  return (
    <div className="mb-6">
      <p className="eyebrow mb-1.5" style={{ color: "var(--text-muted)" }}>
        {t("eyebrow", { date: format.dateTime(now, { weekday: "long", day: "numeric", month: "long" }) })}
      </p>
      <h1 className="font-display text-[34px] sm:text-[44px]" style={{ color: "var(--text)" }}>
        {firstName ? t(`greeting.${greeting}`, { name: firstName }) : t(`greetingAnon.${greeting}`)}
      </h1>
    </div>
  );
}
