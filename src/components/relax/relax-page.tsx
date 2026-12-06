"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Brain, Leaf, PersonStanding, Plus, Trash2, Wind, type LucideIcon } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { BarChart } from "@/components/charts/bar-chart";
import { HeroStat } from "@/components/analysis/fitness-page";
import { HealthConnectCard } from "@/components/relax/health-connect-card";
import { METRIC_COLORS, VOLT } from "@/lib/metric-colors";
import { MINDFUL_TYPES, sessionDay, type MindfulSession, type MindfulType } from "@/lib/mindful";
import { conditionsByNight, hrvDrivers, hrvNights, shiftDay } from "@/lib/hrv-drivers";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
export const MINDFUL_ICONS: Record<MindfulType, LucideIcon> = { breathing: Wind, meditation: Brain, relaxation: Leaf, movement: PersonStanding };
const PRESETS: { type: MindfulType; minutes: number }[] = [
  { type: "breathing", minutes: 5 },
  { type: "meditation", minutes: 10 },
  { type: "relaxation", minutes: 15 },
  { type: "movement", minutes: 20 },
];

const localNow = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const todayStr = () => localNow().slice(0, 10);

export function RelaxPage() {
  const t = useTranslations("relax");
  const format = useFormatter();
  const { mindful, nightHistory, workouts } = useDashboard();
  const { sessions } = mindful;
  const [status, setStatus] = useState<{ text: string; undoId?: string } | null>(null);
  const [custom, setCustom] = useState(false);

  // Minutes per local day.
  const byDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sessions) m.set(sessionDay(s), (m.get(sessionDay(s)) ?? 0) + s.sec / 60);
    return m;
  }, [sessions]);

  const today = todayStr();
  const sumDays = (from: number, to: number) => {
    let mins = 0;
    let n = 0;
    for (let i = from; i < to; i++) {
      const v = byDay.get(shiftDay(today, -i)) ?? 0;
      mins += v;
      if (v) n++;
    }
    return { mins: Math.round(mins), days: n };
  };
  const week = sumDays(0, 7);
  const prevWeek = sumDays(7, 14);
  let streak = 0;
  for (let i = byDay.has(today) ? 0 : 1; byDay.has(shiftDay(today, -i)); i++) streak++;

  const chartDays = Array.from({ length: 28 }, (_, i) => shiftDay(today, i - 27));

  const nights = useMemo(() => hrvNights(nightHistory), [nightHistory]);
  const findings = useMemo(() => hrvDrivers(nights, conditionsByNight(nights, nightHistory, workouts, sessions)), [nights, nightHistory, workouts, sessions]);
  const relaxF = findings.find((f) => f.id === "relaxDay");
  const eveningF = findings.find((f) => f.id === "eveningRelax");

  async function quickLog(type: MindfulType, minutes: number, start = localNow()) {
    const added = await mindful.add(type, minutes, start);
    setStatus(added ? { text: t("logged", { type: t(`types.${type}`), minutes }), undoId: added.id } : { text: t("logFailed") });
  }

  const delta = week.mins - prevWeek.mins;

  return (
    <div className="space-y-5">
      <section aria-labelledby="relax-hero" className="hero-card rounded-3xl p-6 sm:p-7">
        <div className="relative">
          <h2 id="relax-hero" className="eyebrow flex items-center gap-2" style={{ color: VOLT }}>
            <Wind size={14} aria-hidden="true" />
            {t("eyebrow")}
          </h2>
          <dl className="mt-4 grid gap-3 grid-cols-1 sm:grid-cols-3">
            <HeroStat label={t("weekMinutes")} value={String(week.mins)} unit="min" delta={prevWeek.mins ? `${delta >= 0 ? "+" : "−"}${Math.abs(delta)} ${t("vsLastWeek")}` : null} good={delta >= 0} />
            <HeroStat label={t("weekDays")} value={`${week.days}/7`} delta={null} good={null} />
            <HeroStat label={t("streak")} value={String(streak)} unit={t("days", { n: streak })} delta={null} good={null} />
          </dl>

          <div className="mt-6">
            <h3 className="text-[14px] font-semibold" style={{ color: "rgba(255,255,255,0.9)" }}>{t("quickTitle")}</h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {PRESETS.map((p) => {
                const Icon = MINDFUL_ICONS[p.type];
                return (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => quickLog(p.type, p.minutes)}
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-full pl-3 pr-4 text-[14px] font-semibold cursor-pointer transition-transform active:scale-[0.97]"
                    style={{ background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.18)", color: "#fff" }}
                  >
                    <Icon size={17} aria-hidden="true" />
                    {t(`types.${p.type}`)} · {p.minutes} min
                  </button>
                );
              })}
              <button
                type="button"
                aria-expanded={custom}
                aria-controls="custom-log"
                onClick={() => setCustom((c) => !c)}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-full px-4 text-[14px] font-bold cursor-pointer"
                style={{ background: VOLT, color: "#16202a" }}
              >
                <Plus size={17} aria-hidden="true" />
                {t("custom")}
              </button>
            </div>
            <p role="status" aria-live="polite" className="mt-3 min-h-[22px] text-[14px] flex items-center gap-3" style={{ color: "rgba(255,255,255,0.85)" }}>
              {status?.text}
              {status?.undoId && (
                <button
                  type="button"
                  className="underline font-semibold cursor-pointer"
                  style={{ color: VOLT }}
                  onClick={async () => {
                    await mindful.remove(status.undoId!);
                    setStatus({ text: t("undone") });
                  }}
                >
                  {t("undo")}
                </button>
              )}
            </p>
          </div>
        </div>
      </section>

      {custom && <CustomLog onLog={async (type, minutes, start) => { await quickLog(type, minutes, start); setCustom(false); }} />}

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="minutes-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="minutes-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("chartTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("chartSub")}</p>
          <BarChart
            labels={chartDays.map((d) => format.dateTime(new Date(d + "T12:00:00"), { day: "numeric", month: "short" }))}
            datasets={[{ label: t("minutes"), data: chartDays.map((d) => Math.round(byDay.get(d) ?? 0)), backgroundColor: chartDays.map((d) => (d === today ? VOLT : `${METRIC_COLORS.mind}cc`)), borderColor: "transparent", borderWidth: 0, borderRadius: 4 }]}
            height={200}
            ariaLabel={t("chartAria", { mins: Math.round(chartDays.reduce((a, d) => a + (byDay.get(d) ?? 0), 0)) })}
          />
        </section>

        <section aria-labelledby="effect-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="effect-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("effectTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("effectSub")}</p>
          {relaxF && relaxF.n >= 3 && relaxF.nOther >= 3 ? (
            <div className="grid gap-3">
              <Effect label={t("effectDay")} pct={relaxF.diffPct} n={relaxF.n} strength={relaxF.strength} />
              {eveningF && eveningF.n >= 3 && <Effect label={t("effectEvening")} pct={eveningF.diffPct} n={eveningF.n} strength={eveningF.strength} />}
            </div>
          ) : (
            <p className="text-[14px] leading-relaxed" style={{ color: "var(--text-dim)" }}>{t("effectEmpty")}</p>
          )}
          <Link href="/dashboard/hrv" className="inline-block mt-4 text-[14px] font-semibold" style={{ color: "var(--accent-text)" }}>
            {t("effectLink")}
          </Link>
        </section>
      </div>

      <RecentSessions sessions={sessions.slice(0, 12)} onRemove={mindful.remove} />

      <HealthConnectCard />
    </div>
  );
}

function Effect({ label, pct, n, strength }: { label: string; pct: number; n: number; strength: "clear" | "possible" | "none" }) {
  const t = useTranslations("relax");
  const th = useTranslations("hrv");
  const p = Math.round(pct);
  return (
    <div className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
      <div className="flex items-baseline gap-3">
        <span className="flex-1 text-[14px] font-semibold" style={{ color: "var(--text)" }}>{label}</span>
        <span className="font-numeric text-[22px]" style={{ color: p >= 0 ? "var(--good-text)" : "var(--bad-text)" }}>{p >= 0 ? "+" : "−"}{Math.abs(p)}%</span>
      </div>
      <p className="text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>{th(`strength.${strength}`)} · {t("effectN", { n })}</p>
    </div>
  );
}

function CustomLog({ onLog }: { onLog: (type: MindfulType, minutes: number, start: string) => Promise<void> }) {
  const t = useTranslations("relax");
  const [type, setType] = useState<MindfulType>("meditation");
  const [minutes, setMinutes] = useState("10");
  const [when, setWhen] = useState(localNow());
  const [error, setError] = useState(false);
  const label = "block text-[13px] font-semibold mb-1.5";
  const input = "min-h-[44px] rounded-xl px-3 text-[15px] w-full";
  const inputStyle = { background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" };
  return (
    <form
      id="custom-log"
      className="rounded-3xl p-5 sm:p-6 grid gap-4 sm:grid-cols-[auto_120px_220px_auto] items-end"
      style={card}
      onSubmit={async (e) => {
        e.preventDefault();
        const m = Number(minutes);
        if (!Number.isFinite(m) || m <= 0 || m > 360 || !when || when > localNow()) return setError(true);
        setError(false);
        await onLog(type, m, when);
      }}
    >
      <fieldset className="m-0 p-0 border-0">
        <legend className={label} style={{ color: "var(--text)" }}>{t("typeLabel")}</legend>
        <div className="segmented flex-wrap">
          {MINDFUL_TYPES.map((ty) => (
            <button key={ty} type="button" aria-pressed={type === ty} onClick={() => setType(ty)} className={`pill min-h-[36px] px-3.5 rounded-full text-[13px] cursor-pointer ${type === ty ? "pill-active" : ""}`}>
              {t(`types.${ty}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="log-minutes" className={label} style={{ color: "var(--text)" }}>{t("minutesLabel")}</label>
        <input id="log-minutes" type="number" inputMode="numeric" min={1} max={360} value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-invalid={error} aria-describedby={error ? "log-error" : undefined} className={input} style={inputStyle} />
      </div>
      <div>
        <label htmlFor="log-when" className={label} style={{ color: "var(--text)" }}>{t("whenLabel")}</label>
        <input id="log-when" type="datetime-local" max={localNow()} value={when} onChange={(e) => setWhen(e.target.value)} className={input} style={inputStyle} />
      </div>
      <button type="submit" className="min-h-[44px] rounded-full px-5 text-[14px] font-bold cursor-pointer" style={{ background: VOLT, color: "#16202a" }}>{t("save")}</button>
      {error && <p id="log-error" className="sm:col-span-4 text-[13px] m-0" style={{ color: "var(--bad-text)" }}>{t("invalid")}</p>}
    </form>
  );
}

function RecentSessions({ sessions, onRemove }: { sessions: MindfulSession[]; onRemove: (id: string) => Promise<boolean> }) {
  const t = useTranslations("relax");
  const format = useFormatter();
  const when = (s: MindfulSession) => {
    const d = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s.start) ? new Date(s.start) : new Date(s.start.slice(0, 19));
    return format.dateTime(d, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  return (
    <section aria-labelledby="recent-title" className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 id="recent-title" className="font-display text-[18px] mb-3.5" style={{ color: "var(--text)" }}>{t("recentTitle")}</h2>
      {sessions.length === 0 ? (
        <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("recentEmpty")}</p>
      ) : (
        <ul className="grid gap-2 list-none p-0 m-0 grid-cols-1 md:grid-cols-2">
          {sessions.map((s) => {
            const Icon = MINDFUL_ICONS[s.type];
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl px-3.5 py-2.5" style={{ background: "var(--surface-light)" }}>
                <span aria-hidden="true" className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-white" style={{ background: METRIC_COLORS.mind }}>
                  <Icon size={17} strokeWidth={2.2} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold truncate" style={{ color: "var(--text)" }}>
                    {s.title ? `${s.title} · ` : ""}{t(`types.${s.type}`)}
                  </span>
                  <span className="block text-[12px]" style={{ color: "var(--text-muted)" }}>{when(s)} · {t(`source.${s.source}`)}</span>
                </span>
                <span className="font-numeric text-[17px]" style={{ color: "var(--text)" }}>{Math.round(s.sec / 60)}<span className="text-[12px] not-italic font-normal"> min</span></span>
                {s.source === "manual" && (
                  <button type="button" onClick={() => onRemove(s.id)} aria-label={t("remove", { type: t(`types.${s.type}`), when: when(s) })} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0 hover:bg-[var(--border)]" style={{ color: "var(--text-muted)" }}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
