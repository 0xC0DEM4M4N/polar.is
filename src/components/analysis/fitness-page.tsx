"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { TrendingUp } from "lucide-react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { LineChart } from "@/components/charts/line-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { SyncNote } from "@/components/analysis/sync-note";
import { FormCard } from "@/components/form/form-card";
import { METRIC_COLORS, VOLT } from "@/lib/metric-colors";
import { extractRecharge, extractSleep, getDays, getHRV, getSleepDuration } from "@/lib/data-extractors";
import { generateDemoRecharge, generateDemoSleep } from "@/lib/demo-data";
import { fmtDuration, fmtPace } from "@/lib/workouts";
import {
  RACES,
  bestSessionSetup,
  compareWindows,
  currentRunningIndex,
  efficiencySeries,
  fitnessVerdict,
  loadBalance,
  predictRaceSec,
  rollingMean,
  runningIndexSeries,
  weeklyLoad,
  type NightBefore,
} from "@/lib/fitness";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

export function FitnessPage() {
  const t = useTranslations("fitness");
  const format = useFormatter();
  const { workouts, summaries, isDemo, sleep, recharge } = useDashboard();

  const ri = useMemo(() => runningIndexSeries(workouts), [workouts]);
  const eff = useMemo(() => efficiencySeries(workouts), [workouts]);
  const riCmp = compareWindows(ri);
  const effCmp = compareWindows(eff);
  const verdict = fitnessVerdict(riCmp, effCmp);
  const weeks = useMemo(() => weeklyLoad(workouts, summaries), [workouts, summaries]);
  const balance = loadBalance(workouts);
  const currentRi = currentRunningIndex(workouts);

  // The night before each session, for "what sets up your best sessions".
  const nights = useMemo(() => {
    const days = getDays(90);
    const sleepList = extractSleep(isDemo ? { nights: generateDemoSleep(90) } : sleep, days);
    const rechargeList = extractRecharge(isDemo ? { recharges: generateDemoRecharge(90) } : recharge, days);
    const map = new Map<string, NightBefore>();
    for (const d of days) {
      const s = sleepList.find((n) => (n.date || "").startsWith(d));
      const r = rechargeList.find((n) => (n.date || "").startsWith(d));
      const sleepH = s ? getSleepDuration(s) : 0;
      const hrv = r ? getHRV(r) : 0;
      if (sleepH || hrv) map.set(d, { date: d, sleepH: sleepH || null, hrv: hrv || null });
    }
    return map;
  }, [isDemo, sleep, recharge]);
  const setup = useMemo(() => bestSessionSetup(workouts, nights), [workouts, nights]);

  const last4 = weeks.slice(-4);
  const easy = last4.reduce((a, w) => a + w.easySec, 0);
  const hard = last4.reduce((a, w) => a + w.hardSec, 0);
  const easyPct = easy + hard > 0 ? Math.round((easy / (easy + hard)) * 100) : null;

  const short = (d: string) => format.dateTime(new Date(d + "T12:00:00"), { day: "numeric", month: "short" });
  const signed = (n: number, digits = 0) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;

  return (
    <div className="space-y-5">
      <SyncNote />

      {/* The answer first */}
      <section aria-labelledby="verdict-title" className="hero-card rounded-3xl p-6 sm:p-7">
        <div className="relative">
          <h2 id="verdict-title" className="eyebrow flex items-center gap-2" style={{ color: VOLT }}>
            <TrendingUp size={14} aria-hidden="true" />
            {t("question")}
          </h2>
          <p className="font-display text-[30px] sm:text-[36px] mt-2">{t(`verdict.${verdict}`)}</p>
          <p className="mt-2 text-[15px] max-w-[60ch]" style={{ color: "rgba(255,255,255,0.82)" }}>{t(`verdictBody.${verdict}`)}</p>
          <dl className="mt-5 grid gap-3 grid-cols-1 sm:grid-cols-2">
            <HeroStat label={t("riLabel")} value={riCmp ? riCmp.now.toFixed(1) : currentRi ? String(currentRi) : "—"} delta={riCmp ? t("vsPrev", { delta: signed(riCmp.now - riCmp.then, 1) }) : null} good={riCmp ? riCmp.now >= riCmp.then : null} />
            <HeroStat label={t("effLabel")} value={effCmp ? effCmp.now.toFixed(2) : "—"} unit={t("effUnit")} delta={effCmp ? t("vsPrevPct", { delta: signed(effCmp.pct) }) : null} good={effCmp ? effCmp.pct >= 0 : null} />
          </dl>
        </div>
      </section>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        <ChartCard title={t("riTitle")} sub={t("riSub")}>
          {ri.length >= 2 ? (
            <LineChart
              labels={ri.map((p) => short(p.date))}
              datasets={[
                { label: t("riRun"), data: ri.map((p) => p.value), borderColor: `${METRIC_COLORS.recovery}88`, borderWidth: 0, pointRadius: 3 },
                { label: t("riTrend"), data: rollingMean(ri).map((p) => Math.round(p.value * 10) / 10), borderColor: METRIC_COLORS.recovery, borderWidth: 2.5, tension: 0.35, pointRadius: 0 },
              ]}
              height={220}
              ariaLabel={t("riAria", { from: ri[0].value, to: ri[ri.length - 1].value, n: ri.length })}
            />
          ) : (
            <Empty>{t("riEmpty")}</Empty>
          )}
        </ChartCard>
        <ChartCard title={t("effTitle")} sub={t("effSub")}>
          {eff.length >= 2 ? (
            <LineChart
              labels={eff.map((p) => short(p.date))}
              datasets={[
                { label: t("effRun"), data: eff.map((p) => Math.round(p.value * 100) / 100), borderColor: `${METRIC_COLORS.activity}88`, borderWidth: 0, pointRadius: 3 },
                { label: t("riTrend"), data: rollingMean(eff).map((p) => Math.round(p.value * 100) / 100), borderColor: METRIC_COLORS.activity, borderWidth: 2.5, tension: 0.35, pointRadius: 0 },
              ]}
              height={220}
              ariaLabel={t("effAria", { n: eff.length })}
            />
          ) : (
            <Empty>{t("effEmpty")}</Empty>
          )}
        </ChartCard>
      </div>

      <FormCard />

      {/* Training balance */}
      <section aria-labelledby="balance-title" className="rounded-3xl p-5 sm:p-6" style={card}>
        <h2 id="balance-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("balanceTitle")}</h2>
        <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("balanceSub")}</p>
        <div className="grid gap-5 grid-cols-1 lg:grid-cols-[1.4fr_1fr]">
          <BarChart
            labels={weeks.map((w) => short(w.week))}
            datasets={[{ label: t("load"), data: weeks.map((w) => Math.round(w.load)), backgroundColor: weeks.map((_, i) => (i === weeks.length - 1 ? VOLT : `${METRIC_COLORS.activity}99`)), borderColor: "transparent", borderWidth: 0, borderRadius: 4 }]}
            height={200}
            ariaLabel={t("loadAria", { weeks: weeks.length })}
          />
          <div className="grid gap-3 content-start">
            <Callout
              tone={balance.status === "ramping" ? "bad" : balance.status === "steady" || balance.status === "building" ? "good" : "neutral"}
              title={t(`status.${balance.status}`)}
              body={balance.ratio != null ? t("ratioBody", { acute: Math.round(balance.acute), chronic: Math.round(balance.chronic), ratio: balance.ratio.toFixed(2) }) : t("ratioEmpty")}
            />
            <div className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-bold" style={{ color: "var(--text)" }}>{t("easyTitle")}</span>
                <span className="font-numeric text-[22px]" style={{ color: "var(--text)" }}>{easyPct != null ? `${easyPct}%` : "—"}</span>
              </div>
              {easyPct != null && (
                <div aria-hidden="true" className="mt-2 h-2.5 rounded-full overflow-hidden flex" style={{ background: "var(--border)" }}>
                  <span style={{ width: `${easyPct}%`, background: METRIC_COLORS.recovery }} />
                  <span style={{ width: `${100 - easyPct}%`, background: METRIC_COLORS.heartRate }} />
                </div>
              )}
              <p className="text-[13px] mt-2 leading-relaxed" style={{ color: "var(--text-dim)" }}>
                {easyPct == null ? t("easyEmpty") : easyPct >= 75 ? t("easyGood", { pct: easyPct }) : t("easyHard", { pct: easyPct })}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        {/* What sets up your best sessions */}
        <section aria-labelledby="setup-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="setup-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("setupTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("setupSub")}</p>
          {!setup ? (
            <Empty>{t("setupEmpty")}</Empty>
          ) : (
            <>
              <p className="text-[16px] leading-relaxed" style={{ color: "var(--text)" }}>
                {setup.sleepMatters || setup.hrvMatters ? t("setupFound") : t("setupNone", { n: setup.sessions })}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <Compare label={t("sleepBefore")} top={setup.topSleepH != null ? `${setup.topSleepH.toFixed(1)} h` : "—"} rest={setup.restSleepH != null ? `${setup.restSleepH.toFixed(1)} h` : "—"} highlight={setup.sleepMatters} />
                <Compare label={t("hrvBefore")} top={setup.topHrv != null ? `${Math.round(setup.topHrv)} ms` : "—"} rest={setup.restHrv != null ? `${Math.round(setup.restHrv)} ms` : "—"} highlight={setup.hrvMatters} />
              </dl>
              <p className="text-[12px] mt-3" style={{ color: "var(--text-muted)" }}>{t("setupBasis", { n: setup.sessions })}</p>
            </>
          )}
        </section>

        {/* Race predictor */}
        <section aria-labelledby="race-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="race-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("raceTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>
            {currentRi ? t("raceSub", { ri: currentRi }) : t("raceSubEmpty")}
          </p>
          {currentRi ? (
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left" style={{ color: "var(--text-muted)" }}>
                  <th scope="col" className="eyebrow font-bold py-2">{t("raceCol")}</th>
                  <th scope="col" className="eyebrow font-bold py-2">{t("timeCol")}</th>
                  <th scope="col" className="eyebrow font-bold py-2 text-right">{t("paceCol")}</th>
                </tr>
              </thead>
              <tbody>
                {RACES.map((r) => {
                  const sec = predictRaceSec(currentRi, r.metres);
                  return (
                    <tr key={r.key} style={{ borderTop: "1px solid var(--border)" }}>
                      <th scope="row" className="py-2.5 text-left font-semibold" style={{ color: "var(--text)" }}>{t(`races.${r.key}`)}</th>
                      <td className="py-2.5 font-numeric text-[17px]" style={{ color: "var(--text)" }}>{fmtDuration(sec)}</td>
                      <td className="py-2.5 text-right" style={{ color: "var(--text-dim)" }}>{fmtPace(sec / (r.metres / 1000))} /km</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>{t("raceEmpty")}</Empty>
          )}
          {currentRi && <p className="text-[12px] mt-3" style={{ color: "var(--text-muted)" }}>{t("raceNote")}</p>}
        </section>
      </div>
    </div>
  );
}

export function HeroStat({ label, value, unit, delta, good }: { label: string; value: string; unit?: string; delta: string | null; good: boolean | null }) {
  return (
    <div className="rounded-2xl px-4 py-3.5" style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)" }}>
      <dt className="text-[13px]" style={{ color: "rgba(255,255,255,0.76)" }}>{label}</dt>
      <dd className="m-0 flex items-baseline gap-2 flex-wrap">
        <span className="font-numeric text-[28px]">{value}</span>
        {unit && <span className="text-[13px]" style={{ color: "rgba(255,255,255,0.76)" }}>{unit}</span>}
        {delta && <span className="text-[13px] font-bold" style={{ color: good ? VOLT : "#ff8fa3" }}>{delta}</span>}
      </dd>
    </div>
  );
}

export function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{title}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{sub}</p>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-[14px] leading-relaxed" style={{ color: "var(--text-dim)" }}>{children}</p>;
}

function Callout({ tone, title, body }: { tone: "good" | "bad" | "neutral"; title: string; body: string }) {
  const color = tone === "good" ? "var(--good-text)" : tone === "bad" ? "var(--bad-text)" : "var(--text)";
  return (
    <div className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
      <div className="text-[15px] font-bold" style={{ color }}>{title}</div>
      <p className="text-[13px] mt-1 leading-relaxed" style={{ color: "var(--text-dim)" }}>{body}</p>
    </div>
  );
}

function Compare({ label, top, rest, highlight }: { label: string; top: string; rest: string; highlight: boolean }) {
  const t = useTranslations("fitness");
  return (
    <div className="rounded-2xl p-3.5" style={{ background: "var(--surface-light)" }}>
      <dt className="eyebrow" style={{ color: "var(--text-dim)" }}>{label}</dt>
      <dd className="m-0 mt-2 grid gap-1 text-[13px]" style={{ color: "var(--text-dim)" }}>
        <span>
          {t("bestThird")}: <span className="font-numeric text-[17px]" style={{ color: highlight ? "var(--good-text)" : "var(--text)" }}>{top}</span>
        </span>
        <span>
          {t("theRest")}: <span className="font-numeric text-[17px]" style={{ color: "var(--text)" }}>{rest}</span>
        </span>
      </dd>
    </div>
  );
}
