"use client";

import { useTranslations } from "next-intl";
import { Flame, Target } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { useGoal } from "@/hooks/use-goal";
import { goalProgress } from "@/lib/goals";
import { VOLT } from "@/lib/metric-colors";

/** This week against your weekly goal, with your streak of weeks hitting it. */
export function GoalCard() {
  const t = useTranslations("goals");
  const { workouts, isDemo } = useDashboard();
  const { goal, loaded } = useGoal(isDemo);
  const card = { background: "var(--surface)", border: "1px solid var(--border)" };
  if (!loaded) return null;

  if (!goal) {
    return (
      <section className="rounded-3xl p-5 flex items-center gap-4 flex-wrap" style={card}>
        <span aria-hidden="true" className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0" style={{ background: "var(--surface-light)", color: "var(--text)" }}>
          <Target size={20} />
        </span>
        <p className="flex-1 min-w-[200px] text-[15px]" style={{ color: "var(--text)" }}>{t("prompt")}</p>
        <Link href="/dashboard/settings#weekly-goal" className="press inline-flex items-center min-h-[44px] px-5 rounded-full text-[14px] font-bold no-underline" style={{ background: "var(--accent)", color: "var(--accent-ink)" }}>
          {t("set")}
        </Link>
      </section>
    );
  }

  const p = goalProgress(goal, workouts);
  const fmt = (v: number) => (goal.type === "sessions" ? String(Math.round(v)) : v.toFixed(1));
  const R = 34;
  const C = 2 * Math.PI * R;
  const done = p.current >= goal.target;

  return (
    <section aria-labelledby="goal-title" className="rounded-3xl p-5 sm:p-6 flex items-center gap-5 flex-wrap" style={card}>
      <svg viewBox="0 0 84 84" className="w-[84px] h-[84px] shrink-0 -rotate-90" role="img" aria-label={t("ringAria", { pct: Math.round(p.pct * 100) })}>
        <circle cx="42" cy="42" r={R} fill="none" stroke="var(--surface-light)" strokeWidth="9" />
        <circle cx="42" cy="42" r={R} fill="none" stroke={done ? VOLT : "#FF7A1A"} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${C * p.pct} ${C}`} />
      </svg>
      <div className="flex-1 min-w-[200px]">
        <h2 id="goal-title" className="eyebrow" style={{ color: "var(--text-muted)" }}>{t("title")}</h2>
        <p className="mt-1" style={{ color: "var(--text)" }}>
          <span className="font-numeric text-[30px]">{fmt(p.current)}</span>
          <span className="text-[15px]" style={{ color: "var(--text-dim)" }}> {t(`of.${goal.type}`, { target: fmt(goal.target) })}</span>
        </p>
        <p className="text-[13px] mt-0.5" style={{ color: done ? "var(--good-text)" : "var(--text-dim)" }}>
          {done ? t("done") : t("left", { remaining: fmt(goal.target - p.current), unit: t(`unit.${goal.type}`), days: p.daysLeft })}
        </p>
      </div>
      <div className="flex items-center gap-2.5 rounded-2xl px-4 py-3" style={{ background: "var(--surface-light)" }}>
        <Flame size={20} aria-hidden="true" style={{ color: p.streak ? "#FF7A1A" : "var(--text-muted)" }} />
        <span className="text-[14px]" style={{ color: "var(--text)" }}>
          <span className="font-numeric text-[20px]">{p.streak}</span> {t("streak", { n: p.streak })}
        </span>
      </div>
    </section>
  );
}
