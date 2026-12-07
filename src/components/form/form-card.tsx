"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { LineChart } from "@/components/charts/line-chart";
import { METRIC_COLORS } from "@/lib/metric-colors";
import { formSeries, formZone } from "@/lib/form";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/** Fitness, fatigue and form over the last 90 days. */
export function FormCard() {
  const t = useTranslations("form");
  const format = useFormatter();
  const { workouts } = useDashboard();
  const series = useMemo(() => formSeries(workouts), [workouts]);
  const shown = series.slice(-90);
  const today = series[series.length - 1];
  const zone = formZone(today, series.length);
  const r = (x: number) => Math.round(x);

  return (
    <section aria-labelledby="form-title" className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 id="form-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("title")}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("sub")}</p>
      {shown.length < 14 ? (
        <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("empty")}</p>
      ) : (
        <div className="grid gap-5 grid-cols-1 lg:grid-cols-[1.6fr_1fr]">
          <LineChart
            labels={shown.map((d) => format.dateTime(new Date(d.date + "T12:00:00"), { day: "numeric", month: "short" }))}
            datasets={[
              { label: t("fitness"), data: shown.map((d) => r(d.fitness)), borderColor: METRIC_COLORS.recovery, borderWidth: 2.5, tension: 0.3, pointRadius: 0 },
              { label: t("fatigue"), data: shown.map((d) => r(d.fatigue)), borderColor: METRIC_COLORS.heartRate, borderWidth: 1.8, tension: 0.3, pointRadius: 0 },
              { label: t("form"), data: shown.map((d) => r(d.form)), borderColor: METRIC_COLORS.sleep, borderWidth: 1.8, borderDash: [5, 4], tension: 0.3, pointRadius: 0 },
            ]}
            height={240}
            ariaLabel={t("aria", { fitness: r(today.fitness), fatigue: r(today.fatigue), form: r(today.form) })}
          />
          <div className="grid gap-3 content-start">
            <dl className="grid grid-cols-3 gap-2">
              <Stat label={t("fitness")} value={r(today.fitness)} color={METRIC_COLORS.recovery} />
              <Stat label={t("fatigue")} value={r(today.fatigue)} color={METRIC_COLORS.heartRate} />
              <Stat label={t("form")} value={r(today.form)} color={METRIC_COLORS.sleep} signed />
            </dl>
            <div className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
              <div className="text-[15px] font-bold" style={{ color: zone === "overreaching" ? "var(--bad-text)" : zone === "fresh" || zone === "productive" ? "var(--good-text)" : "var(--text)" }}>
                {t(`zone.${zone}`)}
              </div>
              <p className="text-[13px] mt-1 leading-relaxed" style={{ color: "var(--text-dim)" }}>{t(`zoneBody.${zone}`)}</p>
            </div>
            <p className="text-[12px] leading-relaxed m-0" style={{ color: "var(--text-muted)" }}>{t("how")}</p>
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, color, signed }: { label: string; value: number; color: string; signed?: boolean }) {
  return (
    <div className="rounded-2xl px-3 py-2.5" style={{ background: "var(--surface-light)" }}>
      <dt className="text-[12px] flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
        <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: color }} />
        {label}
      </dt>
      <dd className="m-0 font-numeric text-[22px]" style={{ color: "var(--text)" }}>{signed && value > 0 ? "+" : ""}{value < 0 ? "−" + Math.abs(value) : value}</dd>
    </div>
  );
}
