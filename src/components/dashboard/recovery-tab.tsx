"use client";

import { useMemo } from "react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { HrvBaselineCard } from "@/components/charts/hrv-baseline-card";
import { shiftDay } from "@/lib/hrv-drivers";
import { useTranslations } from "next-intl";
import { StatCard } from "@/components/ui/stat-card";
import { NoDataBanner } from "@/components/ui/no-data-banner";
import { LineChart } from "@/components/charts/line-chart";
import { BarChart } from "@/components/charts/bar-chart";
import { extractRecharge, getHRV, getRHR, getRechargeScore } from "@/lib/data-extractors";
import { generateDemoRecharge } from "@/lib/demo-data";
import { getDays, weekOverWeekDelta } from "@/lib/formatters";
import type { RechargeData } from "@/types/polar";

interface RecoveryTabProps {
  recharge: RechargeData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function RecoveryTab({ recharge, range, rangeEnd, isDemo }: RecoveryTabProps) {
  const t = useTranslations("dashboard");
  const days = getDays(range, rangeEnd);

  const rechargeList = useMemo(() => {
    const raw = isDemo ? { recharges: generateDemoRecharge(range, rangeEnd) } : recharge;
    return extractRecharge(raw, days);
  }, [recharge, range, isDemo, days]);

  const hrvList = rechargeList.map((r) => getHRV(r));
  const ansList = rechargeList.map((r) => r.ans_charge ?? r.ans ?? r["ans-charge"] ?? 0);
  const rcList = rechargeList.map((r) => getRechargeScore(r));
  const brList = rechargeList.map((r) => r.breathing_rate_avg ?? r.breathing_rate ?? r.breathing ?? r["breathing-rate"] ?? 0);

  // null means "no readings at all" — distinct from a real average of 0,
  // which is ANS charge's normal/baseline value, not a missing-data signal.
  const avgHrv = hrvList.length ? Math.round(hrvList.reduce((a, b) => a + b, 0) / hrvList.length) : null;
  const avgAns = ansList.length ? Math.round(ansList.reduce((a, b) => a + b, 0) / ansList.length) : null;
  const avgRc = rcList.length ? Math.round(rcList.reduce((a, b) => a + b, 0) / rcList.length) : null;
  const avgBr = brList.length ? Math.round(brList.reduce((a, b) => a + b, 0) / brList.length) : null;

  const labels = days.map((d) => new Date(d).toLocaleDateString(undefined, { weekday: "short" }));
  // Your normal: the median of the 28 nights before this period ends, from the saved
  // night history; falls back to this period's own average when there's no history.
  const { nightHistory } = useDashboard();
  const normal = useMemo(() => {
    const end = days[days.length - 1];
    const prior = Object.entries(nightHistory)
      .filter(([d, n]) => d <= end && d > shiftDay(end, -28) && n.hrv)
      .map(([, n]) => n.hrv!)
      .sort((a, b) => a - b);
    if (prior.length >= 7) return { value: prior[Math.floor(prior.length / 2)], fromHistory: true };
    const vals = hrvList.filter((v) => v > 0);
    return vals.length ? { value: vals.reduce((a, b) => a + b, 0) / vals.length, fromHistory: false } : null;
  }, [nightHistory, days, hrvList]);
  const hasData = isDemo || hrvList.some(Boolean) || rechargeList.some((r) => getRHR(r));

  return (
    <div>
      {!hasData && (
        <NoDataBanner
          title="No recovery data found"
          message={
            <>
              <strong style={{ color: "var(--text)" }}>Wear your Polar device to bed</strong> and sync with the Polar
              Flow app. Recovery data (HRV, nightly recharge) requires sleep tracking, which starts after your first
              night wearing the device.
            </>
          }
        />
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
        <StatCard label={t("stats.avgHrv")} value={avgHrv != null ? avgHrv : "—"} unit="ms" color="#12B3A0" delta={weekOverWeekDelta(hrvList, true)} />
        {/* No delta here — ANS charge is centered on zero, so a percentage
            change vs. a near-zero baseline is meaningless/misleading. */}
        <StatCard label={t("stats.avgAns")} value={avgAns != null ? avgAns : "—"} color="#5ED6C6" />
        <StatCard label={t("stats.avgRecharge")} value={avgRc != null ? avgRc : "—"} color="#0E8C7D" delta={weekOverWeekDelta(rcList, true)} />
        <StatCard label={t("stats.avgBreathing")} value={avgBr != null ? avgBr : "—"} unit="br/min" color="#12B3A0" delta={weekOverWeekDelta(brList, false)} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 mb-3.5">
        <HrvBaselineCard labels={labels} hrv={hrvList} normal={normal} range={range} />
        <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <div className="mb-4">
            <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>ANS Charge</h2>
            <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Autonomic nervous system recovery score</div>
          </div>
          <BarChart
            labels={labels}
            datasets={[
              {
                label: "ANS",
                data: ansList,
                backgroundColor: "#12B3A040",
                borderColor: "#5ED6C6",
                borderWidth: 1,
                borderRadius: 3,
              },
            ]}
            height={220}
            ariaLabel={`Autonomic nervous system charge over the last ${range} days, averaging ${avgAns != null ? avgAns : "no data"}`}
          />
        </div>
      </div>
      <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <div className="mb-4">
          <h2 className="font-display text-sm font-bold" style={{ color: "var(--text)" }}>Nightly Recharge Score</h2>
          <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>Overall recovery quality</div>
        </div>
        <LineChart
          labels={labels}
          datasets={[
            {
              label: "Score",
              data: rcList,
              borderColor: "#0E8C7D",
              backgroundColor: "transparent",
              borderWidth: 2,
              tension: 0.3,
              pointRadius: 2,
            },
          ]}
          height={180}
          ariaLabel={`Nightly recharge score over the last ${range} days, averaging ${avgRc != null ? avgRc : "no data"}`}
        />
      </div>
    </div>
  );
}
