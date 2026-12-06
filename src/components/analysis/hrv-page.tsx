"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { FlaskConical } from "lucide-react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { LineChart } from "@/components/charts/line-chart";
import { ChartCard, HeroStat } from "@/components/analysis/fitness-page";
import { METRIC_COLORS, VOLT } from "@/lib/metric-colors";
import { conditionsByNight, hrvDrivers, hrvNights, type Finding } from "@/lib/hrv-drivers";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const MAX_BAR = 15; // % difference that fills a bar

export function HrvPage() {
  const t = useTranslations("hrv");
  const format = useFormatter();
  const { nightHistory, workouts, mindful } = useDashboard();

  const nights = useMemo(() => hrvNights(nightHistory), [nightHistory]);
  const findings = useMemo(
    () => hrvDrivers(nights, conditionsByNight(nights, nightHistory, workouts, mindful.sessions)),
    [nights, nightHistory, workouts, mindful.sessions]
  );

  if (nights.length < 10) {
    return (
      <div className="rounded-3xl p-8 max-w-[640px]" style={card}>
        <h2 className="font-display text-[22px]" style={{ color: "var(--text)" }}>{t("emptyTitle")}</h2>
        <p className="text-[15px] mt-2 leading-relaxed" style={{ color: "var(--text-dim)" }}>{t("emptyBody", { n: nights.length })}</p>
      </div>
    );
  }

  const last7 = nights.slice(-7);
  const avg7 = last7.reduce((a, n) => a + n.hrv, 0) / last7.length;
  const normal = nights[nights.length - 1].base;
  const nowPct = ((avg7 - normal) / normal) * 100;
  const state = nowPct >= 4 ? "above" : nowPct <= -4 ? "below" : "around";

  const shown = nights.slice(-60);
  const rolling = shown.map((_, i) => {
    const w = shown.slice(Math.max(0, i - 6), i + 1);
    return Math.round(w.reduce((a, n) => a + n.hrv, 0) / w.length);
  });
  const short = (d: string) => format.dateTime(new Date(d + "T12:00:00"), { day: "numeric", month: "short" });

  const up = findings.filter((f) => f.strength !== "none" && f.diffPct > 0);
  const down = findings.filter((f) => f.strength !== "none" && f.diffPct < 0);
  const unclear = findings.filter((f) => f.strength === "none");

  return (
    <div className="space-y-5">
      <section aria-labelledby="hrv-hero" className="hero-card rounded-3xl p-6 sm:p-7">
        <div className="relative">
          <h2 id="hrv-hero" className="eyebrow flex items-center gap-2" style={{ color: VOLT }}>
            <FlaskConical size={14} aria-hidden="true" />
            {t("eyebrow")}
          </h2>
          <p className="font-display text-[28px] sm:text-[34px] mt-2">{t(`state.${state}`, { pct: Math.abs(Math.round(nowPct)) })}</p>
          <p className="mt-2 text-[15px] max-w-[62ch]" style={{ color: "rgba(255,255,255,0.82)" }}>{t("heroBody")}</p>
          <dl className="mt-5 grid gap-3 grid-cols-1 sm:grid-cols-3">
            <HeroStat label={t("last7")} value={String(Math.round(avg7))} unit="ms" delta={`${nowPct >= 0 ? "+" : "−"}${Math.abs(Math.round(nowPct))}%`} good={nowPct >= 0} />
            <HeroStat label={t("normal")} value={String(Math.round(normal))} unit="ms" delta={null} good={null} />
            <HeroStat label={t("nights")} value={String(nights.length)} delta={null} good={null} />
          </dl>
        </div>
      </section>

      <ChartCard title={t("chartTitle")} sub={t("chartSub")}>
        <LineChart
          labels={shown.map((n) => short(n.date))}
          datasets={[
            { label: t("nightly"), data: shown.map((n) => n.hrv), borderColor: `${METRIC_COLORS.recovery}88`, borderWidth: 0, pointRadius: 2.5 },
            { label: t("avg7"), data: rolling, borderColor: METRIC_COLORS.recovery, borderWidth: 2.5, tension: 0.35, pointRadius: 0 },
            { label: t("normalLine"), data: shown.map((n) => Math.round(n.base)), borderColor: "#8a96a3", borderWidth: 1.5, borderDash: [5, 4], pointRadius: 0, tension: 0.4 },
          ]}
          height={230}
          ariaLabel={t("chartAria", { n: shown.length, normal: Math.round(normal) })}
        />
      </ChartCard>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        <FindingList title={t("higherTitle")} empty={t("higherEmpty")} items={up} tone="up" />
        <FindingList title={t("lowerTitle")} empty={t("lowerEmpty")} items={down} tone="down" />
      </div>

      {unclear.length > 0 && (
        <section aria-labelledby="unclear-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="unclear-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("unclearTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-3" style={{ color: "var(--text-muted)" }}>{t("unclearSub")}</p>
          <ul className="flex flex-wrap gap-2 list-none p-0 m-0">
            {unclear.map((f) => (
              <li key={f.id} className="text-[13px] rounded-full px-3 py-1.5" style={{ background: "var(--surface-light)", color: "var(--text-dim)", border: "1px solid var(--border)" }}>
                {t(`cond.${f.id}`)} <span style={{ color: "var(--text-muted)" }}>· {t("nightsN", { n: f.n })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-[13px] leading-relaxed max-w-[80ch]" style={{ color: "var(--text-muted)" }}>{t("method")}</p>
    </div>
  );
}

function FindingList({ title, empty, items, tone }: { title: string; empty: string; items: Finding[]; tone: "up" | "down" }) {
  const t = useTranslations("hrv");
  const color = tone === "up" ? METRIC_COLORS.recovery : METRIC_COLORS.heartRate;
  return (
    <section className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 className="font-display text-[18px] mb-3.5" style={{ color: "var(--text)" }}>{title}</h2>
      {items.length === 0 ? (
        <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{empty}</p>
      ) : (
        <ul className="grid gap-2.5 list-none p-0 m-0">
          {items.map((f) => {
            const pct = Math.round(f.diffPct);
            const ms = Math.round(f.diffMs);
            return (
              <li key={f.id} className="rounded-2xl px-4 py-3" style={{ background: "var(--surface-light)" }}>
                <div className="flex items-baseline gap-3">
                  <span className="flex-1 text-[14px] font-semibold" style={{ color: "var(--text)" }}>{t(`cond.${f.id}`)}</span>
                  <span className="font-numeric text-[20px]" style={{ color: "var(--text)" }}>{pct > 0 ? "+" : "−"}{Math.abs(pct)}%</span>
                </div>
                <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: "var(--border)" }} aria-hidden="true">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (Math.abs(f.diffPct) / MAX_BAR) * 100)}%`, background: color }} />
                </div>
                <p className="text-[12px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                  <span className="font-semibold" style={{ color: f.strength === "clear" ? "var(--text-dim)" : "var(--text-muted)" }}>{t(`strength.${f.strength}`)}</span>
                  {" · "}
                  {t("findingDetail", { ms: `${ms > 0 ? "+" : "−"}${Math.abs(ms)}`, n: f.n, other: f.nOther })}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
