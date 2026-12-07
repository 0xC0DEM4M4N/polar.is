"use client";

import { useTranslations } from "next-intl";
import { LineChart } from "@/components/charts/line-chart";
import { CHART_COLORS } from "@/lib/colors";

/** Nightly HRV against your normal, with a shaded ±10% band. (Moved here from the old Insights page.) */
export function HrvBaselineCard({
  labels,
  hrv,
  normal,
  range,
}: {
  labels: string[];
  hrv: number[];
  normal: { value: number; fromHistory: boolean } | null;
  range: number;
}) {
  const t = useTranslations("dashboard.hrvBaseline");
  const n = normal?.value ?? null;
  return (
    <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
      <div className="mb-4">
        <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>{t("title")}</h2>
        <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
          {n ? t(normal!.fromHistory ? "subHistory" : "subPeriod", { normal: Math.round(n) }) : t("subNone")}
        </div>
      </div>
      <LineChart
        labels={labels}
        datasets={[
          { label: t("hrv"), data: hrv.map((v) => v || null), borderColor: CHART_COLORS.mint, backgroundColor: "transparent", borderWidth: 2, tension: 0.3, pointRadius: 2.5 },
          { label: t("normal"), data: labels.map(() => n), borderColor: CHART_COLORS.orange, borderWidth: 1.5, borderDash: [6, 4], pointRadius: 0, fill: false },
          { label: t("upper"), data: labels.map(() => (n ? n * 1.1 : null)), borderColor: "transparent", pointRadius: 0, fill: "+1", backgroundColor: "rgba(93,202,165,0.12)" },
          { label: t("lower"), data: labels.map(() => (n ? n * 0.9 : null)), borderColor: "transparent", pointRadius: 0, fill: false, backgroundColor: "transparent" },
        ]}
        height={220}
        ariaLabel={t("aria", { days: range, low: n ? Math.round(n * 0.9) : 0, high: n ? Math.round(n * 1.1) : 0 })}
      />
    </div>
  );
}
