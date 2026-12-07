"use client";

import { useMemo, useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Compass, X } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { VOLT } from "@/lib/metric-colors";
import { formSeries, illnessCheck, todayLocal, todaysAdvice } from "@/lib/form";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const TONE = { hard: VOLT, steady: "#12B3A0", easy: "#0EA5E9", rest: "#F43F5E" } as const;

/** Today's suggestion from form, last night's HRV and the illness check. */
export function TodayAdvice() {
  const t = useTranslations("advice");
  const { workouts, nightHistory } = useDashboard();
  const form = useMemo(() => formSeries(workouts), [workouts]);
  const illness = useMemo(() => illnessCheck(nightHistory), [nightHistory]);
  const result = useMemo(() => todaysAdvice(form, nightHistory, illness), [form, nightHistory, illness]);
  if (!form.length && result.hrvPct == null) return null;

  return (
    <div className="space-y-3">
      {illness?.flagged && <IllnessBanner check={illness} />}
      <section aria-labelledby="advice-title" className="rounded-3xl p-5 sm:p-6 flex gap-4 items-start" style={card}>
        <span aria-hidden="true" className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ background: TONE[result.advice], color: result.advice === "hard" ? "#16202a" : "#fff" }}>
          <Compass size={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="advice-title" className="eyebrow" style={{ color: "var(--text-muted)" }}>{t("eyebrow")}</h2>
          <p className="font-display text-[22px] sm:text-[24px] mt-0.5" style={{ color: "var(--text)" }}>{t(`advice.${result.advice}`)}</p>
          <ul className="mt-2 flex flex-wrap gap-1.5 list-none p-0 m-0">
            {result.reasons.map((r) => (
              <li key={r} className="text-[13px] rounded-full px-3 py-1" style={{ background: "var(--surface-light)", color: "var(--text-dim)" }}>
                {t(`reason.${r}`, { pct: result.hrvPct != null ? Math.abs(Math.round(result.hrvPct)) : 0 })}
              </li>
            ))}
          </ul>
          <Link href="/dashboard/fitness#form-title" className="inline-block mt-3 text-[13px] font-semibold" style={{ color: "var(--accent-text)" }}>
            {t("more")}
          </Link>
        </div>
      </section>
    </div>
  );
}

function IllnessBanner({ check }: { check: NonNullable<ReturnType<typeof illnessCheck>> }) {
  const t = useTranslations("advice.illness");
  const key = `polar.illnessDismissed.${todayLocal()}`;
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(key) === "1");
    } catch {
      setHidden(false);
    }
  }, [key]);
  if (hidden) return null;
  const s = check.signals;
  return (
    <section role="status" aria-labelledby="illness-title" className="rounded-3xl p-5 flex gap-3.5 items-start" style={{ background: "color-mix(in srgb, #F43F5E 12%, var(--surface))", border: "1px solid color-mix(in srgb, #F43F5E 45%, var(--border))" }}>
      <AlertTriangle size={22} aria-hidden="true" className="shrink-0 mt-0.5" style={{ color: "var(--bad-text)" }} />
      <div className="flex-1 min-w-0">
        <h2 id="illness-title" className="text-[16px] font-bold" style={{ color: "var(--text)" }}>{t("title")}</h2>
        <p className="text-[14px] mt-1 leading-relaxed" style={{ color: "var(--text-dim)" }}>
          {t("body", {
            rhr: s.rhr != null ? Math.round(s.rhr) : 0,
            hrv: s.hrvPct != null ? Math.abs(Math.round(s.hrvPct)) : 0,
            br: s.br != null ? s.br.toFixed(1) : "0",
          })}
        </p>
        <p className="text-[12px] mt-1.5" style={{ color: "var(--text-muted)" }}>{t("note")}</p>
      </div>
      <button
        type="button"
        aria-label={t("dismiss")}
        onClick={() => {
          try {
            localStorage.setItem(key, "1");
          } catch {
            /* hide for this visit only */
          }
          setHidden(true);
        }}
        className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
        style={{ color: "var(--text-muted)" }}
      >
        <X size={17} aria-hidden="true" />
      </button>
    </section>
  );
}
