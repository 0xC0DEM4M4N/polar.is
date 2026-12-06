"use client";

import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { ExportMenu } from "@/components/ui/export-menu";

const PRESETS = [7, 14, 28];

export function PeriodToolbar() {
  const t = useTranslations("dashboard");
  const {
    range,
    rangeEnd,
    customFrom,
    customTo,
    dateBounds,
    selectPreset,
    setCustomFrom,
    setCustomTo,
    sleep,
    recharge,
    activity,
    isDemo,
    refresh,
  } = useDashboard();

  const inputStyle = { background: "var(--input-bg)", border: "1px solid var(--border)", color: "var(--text-dim)" };

  return (
    <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div role="group" aria-label={t("period")} className="flex items-center gap-3 flex-wrap">
        <span className="eyebrow" style={{ color: "var(--text-muted)" }} aria-hidden="true">
          {t("period")}
        </span>
        <div className="segmented">
          {PRESETS.map((r) => {
            const active = range === r && !rangeEnd;
            return (
              <button
                key={r}
                type="button"
                onClick={() => selectPreset(r)}
                aria-pressed={active}
                aria-label={t("lastNDays", { count: r })}
                className={`pill min-h-[32px] px-4 rounded-full text-[13px] cursor-pointer ${active ? "pill-active" : ""}`}
              >
                {r}d
              </button>
            );
          })}
        </div>
        {dateBounds && (
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              aria-label={t("customStart")}
              value={customFrom}
              min={dateBounds.min}
              max={customTo || dateBounds.max}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="text-[12px] rounded-full px-3 min-h-[36px]"
              style={inputStyle}
            />
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }} aria-hidden="true">–</span>
            <input
              type="date"
              aria-label={t("customEnd")}
              value={customTo}
              min={customFrom || dateBounds.min}
              max={dateBounds.max}
              onChange={(e) => setCustomTo(e.target.value)}
              className="text-[12px] rounded-full px-3 min-h-[36px]"
              style={inputStyle}
            />
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        <ExportMenu sleep={sleep} recharge={recharge} activity={activity} range={range} rangeEnd={rangeEnd} isDemo={isDemo} />
        <RefreshButton onClick={refresh} label={t("refresh")} />
      </div>
    </div>
  );
}

export function RefreshButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press inline-flex items-center gap-1.5 min-h-[36px] text-[12px] font-semibold rounded-full px-3.5 cursor-pointer"
      style={{ color: "var(--text)", border: "1px solid var(--border)", background: "var(--surface-light)" }}
    >
      <RefreshCw size={12} aria-hidden="true" />
      {label}
    </button>
  );
}
