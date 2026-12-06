"use client";

import { useEffect, useRef, useState } from "react";
import { buildExportRows, rowsToCSV, downloadFile } from "@/lib/export";
import { generateDemoSleep, generateDemoRecharge, generateDemoActivity, generateDemoWeight } from "@/lib/demo-data";
import { getDays } from "@/lib/formatters";
import type { SleepData, RechargeData, ActivityData } from "@/types/polar";
import type { WeightEntry } from "@/types/weight";

interface ExportMenuProps {
  sleep: SleepData | null;
  recharge: RechargeData | null;
  activity: ActivityData | null;
  range: number;
  rangeEnd?: string;
  isDemo: boolean;
}

export function ExportMenu({ sleep, recharge, activity, range, rangeEnd, isDemo }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  function close() {
    setClosing(true);
    window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
    }, 120);
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) && open) close();
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  async function getWeightEntries(): Promise<WeightEntry[]> {
    if (isDemo) return generateDemoWeight(365);
    try {
      const res = await fetch("/api/auth/weight?range=365");
      if (!res.ok) return [];
      const data = (await res.json()) as { entries?: WeightEntry[] };
      return data.entries ?? [];
    } catch {
      return [];
    }
  }

  async function handleExport(format: "csv" | "json") {
    setBusy(true);
    close();
    try {
      const days = getDays(range, rangeEnd);
      const sleepData = isDemo ? { nights: generateDemoSleep(range, rangeEnd) } : sleep;
      const rechargeData = isDemo ? { recharges: generateDemoRecharge(range, rangeEnd) } : recharge;
      const activityData = isDemo ? { activities: generateDemoActivity(range, rangeEnd) } : activity;
      const weight = await getWeightEntries();
      const rows = buildExportRows(days, sleepData, rechargeData, activityData, weight);
      const stamp = new Date().toISOString().split("T")[0];
      if (format === "csv") {
        downloadFile(`polar-is-export-${stamp}.csv`, rowsToCSV(rows), "text/csv;charset=utf-8");
      } else {
        downloadFile(`polar-is-export-${stamp}.json`, JSON.stringify(rows, null, 2), "application/json");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => (open ? close() : setOpen(true))}
        disabled={busy}
        className="press min-h-[36px] text-[12px] font-semibold rounded-full px-3.5 cursor-pointer flex items-center gap-1.5"
        style={{ color: "var(--text)", border: "1px solid var(--border)", background: "var(--surface-light)", opacity: busy ? 0.6 : 1 }}
      >
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        {busy ? "Exporting…" : "Export"}
      </button>
      {(open || closing) && (
        <div
          className={`glass-popover absolute right-0 top-full mt-2 rounded-2xl py-2 min-w-[160px] z-50 ${closing ? "materialize-exit" : "materialize-enter"}`}
        >
          <button
            onClick={() => handleExport("csv")}
            className="menu-item w-full text-left px-4 min-h-[36px] text-xs cursor-pointer"
            style={{ color: "var(--text-dim)", background: "transparent" }}
          >
            Download CSV
          </button>
          <button
            onClick={() => handleExport("json")}
            className="menu-item w-full text-left px-4 min-h-[36px] text-xs cursor-pointer"
            style={{ color: "var(--text-dim)", background: "transparent" }}
          >
            Download JSON
          </button>
        </div>
      )}
    </div>
  );
}
