"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ui/toast";
import { StatCard } from "@/components/ui/stat-card";
import { LineChart } from "@/components/charts/line-chart";
import { useWeightData } from "@/hooks/use-weight-data";
import { useAuth } from "@/components/providers/auth-provider";
import { generateDemoWeight } from "@/lib/demo-data";
import { pctDelta } from "@/lib/formatters";
import { computeBmi } from "@/lib/body";
import type { WeightEntry } from "@/types/weight";

interface BodyTabProps {
  isDemo: boolean;
}

const RANGE_DAYS = 180;

export function BodyTab({ isDemo }: BodyTabProps) {
  const [demoEntries, setDemoEntries] = useState<WeightEntry[]>(() => generateDemoWeight(RANGE_DAYS));
  const { entries: realEntries, error, addEntry, deleteEntry } = useWeightData(!isDemo, RANGE_DAYS);
  const [weightInput, setWeightInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const toast = useToast();
  const tt = useTranslations("toast");

  // Height/target weight live on the profile (real accounts) or as local
  // in-memory state (demo mode, matching demoEntries' own pattern) rather
  // than a separate store, since they're just two more personal settings.
  const { profile, refreshProfile } = useAuth();
  const [demoHeightCm, setDemoHeightCm] = useState<number | undefined>(175);
  const [demoTargetWeightKg, setDemoTargetWeightKg] = useState<number | undefined>(undefined);
  const heightCm = isDemo ? demoHeightCm : profile?.heightCm;
  const targetWeightKg = isDemo ? demoTargetWeightKg : profile?.targetWeightKg;

  const [heightInput, setHeightInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [savingBodyInfo, setSavingBodyInfo] = useState(false);

  const entries = isDemo ? demoEntries : realEntries;
  const sorted = useMemo(() => [...entries].sort((a, b) => a.date.localeCompare(b.date)), [entries]);
  const latest = sorted[sorted.length - 1] ?? null;
  const currentKg = latest?.weightKg ?? null;

  function closestOnOrBefore(daysAgo: number): WeightEntry | null {
    const target = new Date();
    target.setDate(target.getDate() - daysAgo);
    const targetStr = target.toISOString().split("T")[0];
    const candidates = sorted.filter((e) => e.date <= targetStr);
    return candidates[candidates.length - 1] ?? null;
  }

  const weekAgo = closestOnOrBefore(7);
  const monthAgo = closestOnOrBefore(30);
  const weekDelta = currentKg != null && weekAgo ? pctDelta(currentKg, weekAgo.weightKg, false, "vs 7 days ago") : null;
  const monthDelta = currentKg != null && monthAgo ? pctDelta(currentKg, monthAgo.weightKg, false, "vs 30 days ago") : null;

  const allTimeLow = sorted.length ? Math.min(...sorted.map((e) => e.weightKg)) : null;
  const allTimeHigh = sorted.length ? Math.max(...sorted.map((e) => e.weightKg)) : null;

  const daysSinceLastLog = latest
    ? Math.floor((Date.now() - new Date(latest.date + "T00:00:00").getTime()) / 86400000)
    : null;

  const bmi = currentKg != null && heightCm ? computeBmi(currentKg, heightCm) : null;

  async function handleSaveBodyInfo(e: FormEvent) {
    e.preventDefault();
    const height = heightInput ? Number(heightInput) : undefined;
    const target = targetInput ? Number(targetInput) : undefined;
    if (height != null && (height < 100 || height > 250)) {
      setFormError("Height should be between 100 and 250 cm");
      return;
    }
    if (target != null && (target < 20 || target > 500)) {
      setFormError("Target weight should be between 20 and 500 kg");
      return;
    }
    setFormError(null);
    setSavingBodyInfo(true);
    try {
      if (isDemo) {
        if (height != null) setDemoHeightCm(height);
        if (target != null) setDemoTargetWeightKg(target);
      } else {
        // Only include a field if that input was actually filled in — the
        // route treats a present-but-null field as "clear it" and an
        // absent field as "leave it alone", so sending null for whichever
        // box the user left blank would silently wipe out the other one.
        const payload: Record<string, number> = {};
        if (height != null) payload.heightCm = height;
        if (target != null) payload.targetWeightKg = target;
        await fetch("/api/auth/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        await refreshProfile();
      }
      setHeightInput("");
      setTargetInput("");
      toast({ text: tt("bodySaved") });
    } catch {
      toast({ text: tt("saveFailed"), tone: "error" });
    } finally {
      setSavingBodyInfo(false);
    }
  }

  const chartLabels = sorted.map((e) =>
    new Date(e.date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })
  );

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    const kg = parseFloat(weightInput);
    if (!kg || kg <= 0 || kg > 500) {
      setFormError("Enter a weight between 0 and 500 kg");
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      if (isDemo) {
        const today = new Date().toISOString().split("T")[0];
        setDemoEntries((prev) => [
          ...prev.filter((p) => p.date !== today),
          { date: today, weightKg: kg, createdAt: new Date().toISOString() },
        ]);
      } else {
        await addEntry(kg);
      }
      setWeightInput("");
      toast({ text: tt("weightLogged", { kg }) });
    } catch {
      toast({ text: tt("saveFailed"), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(date: string) {
    if (isDemo) {
      setDemoEntries((prev) => prev.filter((p) => p.date !== date));
      toast({ text: tt("weightRemoved"), tone: "info" });
      return;
    }
    try {
      await deleteEntry(date);
      toast({ text: tt("weightRemoved"), tone: "info" });
    } catch {
      toast({ text: tt("removeFailed"), tone: "error" });
    }
  }

  return (
    <div>
      {/* Quick-add — pinned at the top so logging weight is a two-tap action */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl p-5 mb-3.5 flex items-end gap-3 flex-wrap"
        style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
      >
        <div className="flex-1 min-w-[140px]">
          <label className="text-[10px] tracking-widest uppercase block mb-1.5" style={{ color: "var(--text-muted)" }}>
            Log today&rsquo;s weight
          </label>
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            placeholder="e.g. 78.4"
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            className="w-full rounded-lg px-3 py-2 text-sm outline-none"
            style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
          />
        </div>
        <button
          type="submit"
          disabled={saving || !weightInput}
          className="press text-xs rounded-lg px-4 py-2.5 cursor-pointer font-medium"
          style={{ background: "var(--accent)", color: "var(--accent-ink)", opacity: saving || !weightInput ? 0.6 : 1 }}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {formError && <div className="text-[11px] w-full" style={{ color: "var(--error-text)" }}>{formError}</div>}
        {error && <div className="text-[11px] w-full" style={{ color: "var(--error-text)" }}>{error}</div>}
      </form>

      {daysSinceLastLog !== null && daysSinceLastLog >= 6 && (
        <div
          className="rounded-lg px-4 py-2.5 mb-3.5 text-xs"
          style={{ background: "rgba(239,159,39,0.12)", border: "1px solid rgba(239,159,39,0.3)", color: "var(--text)" }}
        >
          Last logged {daysSinceLastLog} days ago — worth a check-in this week.
        </div>
      )}
      {!latest && (
        <div className="rounded-lg px-4 py-2.5 mb-3.5 text-xs" style={{ color: "var(--text-muted)" }}>
          No entries yet — log your first weight above to start the trend.
        </div>
      )}

      {/* Height/target weight — the inputs BMI and the chart's healthy-range
          band and target line below are derived from. */}
      <div className="rounded-xl p-5 mb-3.5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <h2 className="font-display text-sm font-bold mb-3" style={{ color: "var(--text)" }}>Body Details</h2>
        <form onSubmit={handleSaveBodyInfo} className="flex items-end gap-3 flex-wrap mb-3">
          <div className="min-w-[120px]">
            <label className="text-[10px] tracking-widest uppercase block mb-1.5" style={{ color: "var(--text-muted)" }}>
              Height (cm)
            </label>
            <input
              type="number"
              inputMode="decimal"
              placeholder={heightCm ? String(heightCm) : "e.g. 175"}
              value={heightInput}
              onChange={(e) => setHeightInput(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
            />
          </div>
          <div className="min-w-[120px]">
            <label className="text-[10px] tracking-widest uppercase block mb-1.5" style={{ color: "var(--text-muted)" }}>
              Target weight (kg)
            </label>
            <input
              type="number"
              step="0.1"
              inputMode="decimal"
              placeholder={targetWeightKg ? String(targetWeightKg) : bmi ? `${bmi.healthyRangeKg.min}–${bmi.healthyRangeKg.max}` : "optional"}
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="w-full rounded-lg px-3 py-2 text-sm outline-none"
              style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
            />
          </div>
          <button
            type="submit"
            disabled={savingBodyInfo || (!heightInput && !targetInput)}
            className="press text-xs rounded-lg px-4 py-2.5 cursor-pointer font-medium"
            style={{
              background: "var(--surface-light)",
              border: "1px solid var(--border)",
              color: "var(--text-dim)",
              opacity: savingBodyInfo || (!heightInput && !targetInput) ? 0.6 : 1,
            }}
          >
            {savingBodyInfo ? "Saving…" : "Save"}
          </button>
        </form>
        {formError && <div className="text-[11px] mb-3" style={{ color: "var(--error-text)" }}>{formError}</div>}

        {bmi ? (
          <div className="flex items-center gap-4 flex-wrap text-xs" style={{ color: "var(--text-dim)" }}>
            <span>
              <strong style={{ color: "var(--text)" }}>BMI {bmi.bmi}</strong> — {bmi.category}
            </span>
            <span>
              Healthy range for {heightCm}cm:{" "}
              <strong style={{ color: "var(--text)" }}>
                {bmi.healthyRangeKg.min}–{bmi.healthyRangeKg.max} kg
              </strong>
            </span>
            {targetWeightKg && (
              <span>
                Target: <strong style={{ color: "var(--text)" }}>{targetWeightKg} kg</strong>
                {currentKg != null && (
                  <>
                    {" "}
                    ({currentKg > targetWeightKg ? "−" : "+"}
                    {Math.abs(currentKg - targetWeightKg).toFixed(1)} kg to go)
                  </>
                )}
              </span>
            )}
          </div>
        ) : (
          <div className="text-xs" style={{ color: "var(--text-muted)" }}>
            Add your height to see your BMI and a suggested healthy weight range.
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-5">
        <StatCard label="Current" value={currentKg != null ? currentKg.toFixed(1) : "—"} unit="kg" color="#0EA5E9" />
        <StatCard label="7-day change" value={weekAgo ? (currentKg! - weekAgo.weightKg).toFixed(1) : "—"} unit="kg" color="#0EA5E9" delta={weekDelta} />
        <StatCard label="30-day change" value={monthAgo ? (currentKg! - monthAgo.weightKg).toFixed(1) : "—"} unit="kg" color="#0EA5E9" delta={monthDelta} />
        <StatCard label="All-time low / high" value={allTimeLow != null ? `${allTimeLow.toFixed(1)}–${allTimeHigh!.toFixed(1)}` : "—"} unit="kg" color="#0EA5E9" />
      </div>

      <div className="rounded-xl p-5 mb-3.5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
        <h2 className="font-display text-sm font-bold mb-4" style={{ color: "var(--text)" }}>Weight Over Time</h2>
        {sorted.length ? (
          <LineChart
            labels={chartLabels}
            datasets={[
              {
                label: "Weight (kg)",
                data: sorted.map((e) => e.weightKg),
                borderColor: "#0EA5E9",
                backgroundColor: "rgba(14,165,233,0.12)",
                fill: true,
                borderWidth: 2,
                tension: 0.3,
                pointRadius: 3,
              },
              // Shaded band for the WHO-healthy weight range at this
              // height — the "Upper" line fills down to "Lower" (the very
              // next dataset), same technique Insights uses for the HRV
              // baseline zone.
              ...(bmi
                ? [
                    {
                      label: "Healthy range (upper)",
                      data: chartLabels.map(() => bmi.healthyRangeKg.max),
                      borderColor: "transparent",
                      pointRadius: 0,
                      fill: "+1" as const,
                      backgroundColor: "rgba(14,165,233,0.08)",
                    },
                    {
                      label: "Healthy range (lower)",
                      data: chartLabels.map(() => bmi.healthyRangeKg.min),
                      borderColor: "transparent",
                      pointRadius: 0,
                      fill: false,
                      backgroundColor: "transparent",
                    },
                  ]
                : []),
              ...(targetWeightKg
                ? [
                    {
                      label: "Target",
                      data: chartLabels.map(() => targetWeightKg),
                      borderColor: "#0369A1",
                      backgroundColor: "transparent",
                      borderWidth: 1.5,
                      borderDash: [6, 4],
                      pointRadius: 0,
                      fill: false,
                    },
                  ]
                : []),
            ]}
            height={220}
            ariaLabel={`Weight over time, currently ${currentKg != null ? currentKg.toFixed(1) : "no data"} kilograms, ranging from ${allTimeLow != null ? allTimeLow.toFixed(1) : "no data"} to ${allTimeHigh != null ? allTimeHigh.toFixed(1) : "no data"} kilograms${bmi ? `, healthy range ${bmi.healthyRangeKg.min} to ${bmi.healthyRangeKg.max} kilograms` : ""}${targetWeightKg ? `, target ${targetWeightKg} kilograms` : ""}`}
          />
        ) : (
          <div className="h-[220px] flex items-center justify-center text-sm" style={{ color: "var(--text-muted)" }}>
            No data yet
          </div>
        )}
      </div>

      {sorted.length > 0 && (
        <div className="rounded-xl p-5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
          <h2 className="font-display text-sm font-bold mb-4" style={{ color: "var(--text)" }}>Recent Entries</h2>
          <div className="space-y-2">
            {sorted
              .slice()
              .reverse()
              .slice(0, 8)
              .map((entry) => (
                <div key={entry.date} className="flex items-center justify-between text-xs">
                  <span style={{ color: "var(--text-muted)" }}>
                    {new Date(entry.date + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                  </span>
                  <span style={{ color: "var(--text)" }}>{entry.weightKg.toFixed(1)} kg</span>
                  <button
                    onClick={() => handleDelete(entry.date)}
                    className="press cursor-pointer text-[11px]"
                    style={{ color: "var(--text-dim)", background: "transparent", border: "none" }}
                  >
                    Remove
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
