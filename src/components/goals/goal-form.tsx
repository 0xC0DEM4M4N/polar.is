"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { useGoal } from "@/hooks/use-goal";
import type { GoalType } from "@/lib/goals";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const MAX: Record<GoalType, number> = { distance: 1000, time: 50, sessions: 30 };

/** Settings card for the weekly goal shown on the Overview. */
export function GoalForm() {
  const t = useTranslations("goals");
  const { isDemo } = useAuth();
  const { goal, loaded, saveGoal } = useGoal(isDemo);
  const ids = useId();
  const [type, setType] = useState<GoalType>("distance");
  const [target, setTarget] = useState("30");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  useEffect(() => {
    if (goal) {
      setType(goal.type);
      setTarget(String(goal.target));
    }
  }, [goal]);

  const value = Number(target);
  const valid = Number.isFinite(value) && value > 0 && value <= MAX[type];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setStatus((await saveGoal({ type, target: value })) ? "saved" : "error");
  }

  return (
    <section id="weekly-goal" aria-labelledby={`${ids}-t`} className="rounded-2xl p-6 sm:p-8 scroll-mt-24" style={card}>
      <h2 id={`${ids}-t`} className="font-display text-lg mb-1" style={{ color: "var(--text)" }}>{t("formTitle")}</h2>
      <p className="text-[13px] mb-5" style={{ color: "var(--text-dim)" }}>{t("formHint")}</p>
      {!loaded ? null : (
        <form onSubmit={submit} className="space-y-5">
          <fieldset>
            <legend className="text-[11px] tracking-widest uppercase mb-2" style={{ color: "var(--text-muted)" }}>{t("typeLabel")}</legend>
            <div className="segmented flex-wrap">
              {(["distance", "time", "sessions"] as GoalType[]).map((g) => (
                <label key={g} className={`pill min-h-[36px] px-4 rounded-full text-[13px] cursor-pointer inline-flex items-center ${type === g ? "pill-active" : ""}`}>
                  <input type="radio" name={`${ids}-type`} value={g} checked={type === g} onChange={() => { setType(g); setStatus("idle"); }} className="sr-only" />
                  {t(`types.${g}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={`${ids}-target`} className="text-[11px] tracking-widest uppercase block mb-1.5" style={{ color: "var(--text-muted)" }}>
              {t("targetLabel", { unit: t(`unit.${type}`) })}
            </label>
            <input
              id={`${ids}-target`}
              type="number"
              inputMode="decimal"
              min={type === "sessions" ? 1 : 0.5}
              max={MAX[type]}
              step={type === "sessions" ? 1 : 0.5}
              value={target}
              onChange={(e) => { setTarget(e.target.value); setStatus("idle"); }}
              aria-invalid={!valid}
              aria-describedby={!valid ? `${ids}-err` : undefined}
              className="w-32 rounded-lg px-3 py-2 text-sm"
              style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
            />
            {!valid && <p id={`${ids}-err`} className="text-[12px] mt-1.5" style={{ color: "var(--error-text)" }}>{t("invalid", { max: MAX[type] })}</p>}
          </div>
          <div aria-live="polite" className="text-[13px]" style={{ color: status === "error" ? "var(--error-text)" : "var(--good-text)" }}>
            {status === "saved" ? t("saved") : status === "error" ? t("saveFailed") : ""}
          </div>
          <div className="flex gap-3 flex-wrap">
            <button type="submit" disabled={!valid} className="press bg-mint text-dark text-sm font-bold px-5 min-h-[44px] rounded-full cursor-pointer" style={{ opacity: valid ? 1 : 0.5 }}>
              {t("save")}
            </button>
            {goal && (
              <button type="button" onClick={async () => { await saveGoal(null); setStatus("idle"); }} className="press text-sm px-5 min-h-[44px] rounded-full cursor-pointer" style={{ color: "var(--text-dim)", border: "1px solid var(--border)", background: "transparent" }}>
                {t("remove")}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
