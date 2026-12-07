"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LineChart as Spark, SlidersHorizontal, Sparkles } from "lucide-react";
import { Radar, type RadarSeries } from "@/components/trends/radar";
import { CustomiseDialog } from "@/components/trends/customise-dialog";
import { Explorer } from "@/components/trends/explorer";
import { useTrendSettings, type CompareWith } from "@/components/trends/use-trend-settings";
import { useTrendSeries } from "@/hooks/use-trend-series";
import { shiftDay } from "@/lib/hrv-drivers";
import { todayLocal } from "@/lib/form";
import { change, daysIn, fmtValue, GROUP_COLORS, metricById, PRESET_VIEWS, radarRatio, TREND_METRICS, windows, windowValue } from "@/lib/trends";
import type { ActivityData, RechargeData, SleepData } from "@/types/polar";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

export function TrendsPage({ sleep, recharge, activity, range, rangeEnd, isDemo }: { sleep: SleepData | null; recharge: RechargeData | null; activity: ActivityData | null; range: number; rangeEnd?: string; isDemo: boolean }) {
  const t = useTranslations("trends");
  const locale = useLocale();
  const { settings, update } = useTrendSettings();
  const { series, first, target } = useTrendSeries(sleep, recharge, activity, isDemo);
  const [customising, setCustomising] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [ex, setEx] = useState<[string, string]>(["sleepH", "hrv"]);

  // Completed days only: today is still in progress.
  const end = rangeEnd ?? shiftDay(todayLocal(), -1);
  const w = useMemo(() => windows(range, end), [range, end]);

  const rows = useMemo(
    () =>
      TREND_METRICS.map((m) => {
        const s = series[m.id];
        const v = (win: typeof w.period) => windowValue(m, s, win, first[m.id] ?? (s && s.size ? [...s.keys()].sort()[0] : null));
        const value = v(w.period);
        const values = { previous: v(w.previous), normal: v(w.normal), lastYear: v(w.lastYear) };
        const cmp = values[settings.compare];
        const days = daysIn(w.period);
        const spark = days.map((d) => s?.get(d) ?? (m.perWeek ? 0 : null));
        return { m, value, values, cmp, ch: change(m, value, cmp, target), spark };
      }),
    [series, first, w, settings.compare, target]
  );
  const available = new Set(rows.filter((r) => r.value != null).map((r) => r.m.id));
  const spokes = settings.spokes.filter((id) => metricById(id));
  const rowOf = (id: string) => rows.find((r) => r.m.id === id)!;

  const radarSeries: RadarSeries[] = [];
  const ratios = (key: "previous" | "lastYear" | "current") =>
    spokes.map((id) => {
      const r = rowOf(id);
      const v = key === "current" ? r.value : r.values[key];
      return radarRatio(r.m, v, r.values.normal ?? r.values.previous, target);
    });
  radarSeries.push({ key: "normal", label: t("legend.normal"), values: spokes.map(() => 1), stroke: "var(--text-muted)", fill: "none", width: 1.5, dash: "5 4" });
  if (settings.showLastYear) radarSeries.push({ key: "lastYear", label: t("legend.lastYear"), values: ratios("lastYear"), stroke: "#C026D3", fill: "rgba(192,38,211,0.06)", width: 1.5 });
  if (settings.showPrevious) radarSeries.push({ key: "previous", label: t("legend.previous"), values: ratios("previous"), stroke: "#0EA5E9", fill: "rgba(14,165,233,0.08)", width: 1.5 });
  radarSeries.push({ key: "current", label: t("legend.current", { n: range }), values: ratios("current"), stroke: "var(--accent-text)", fill: "color-mix(in srgb, var(--accent-text) 18%, transparent)", width: 2.5 });

  const changes = rows.filter((r) => r.ch && r.value != null).sort((a, b) => Math.abs(b.ch!.pct) - Math.abs(a.ch!.pct));

  const pick = (id: string) => {
    const next = picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id].slice(-2);
    setPicked(next);
    if (next.length === 2) {
      setEx([next[0], next[1]]);
      document.getElementById("explore")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      setPicked([]);
    }
  };

  const facts = changes.map((r) => ({ id: r.m.id, value: r.value!, cmp: r.cmp }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center">
        <label htmlFor="compare-with" className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: "var(--text-muted)" }}>
          {t("compareWith")}
          <select id="compare-with" value={settings.compare} onChange={(e) => update({ compare: e.target.value as CompareWith })} className="min-h-[44px] rounded-full px-4 text-[14px] font-semibold cursor-pointer" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>
            {(["previous", "normal", "lastYear"] as const).map((c) => <option key={c} value={c}>{t(`compare.${c}`, { n: range })}</option>)}
          </select>
        </label>
        <a href="#explore" className="press sm:ml-auto inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full text-[14px] font-bold no-underline" style={{ background: "#c6f432", color: "#16202a" }}>
          <Spark size={16} aria-hidden="true" />
          {t("compareTwo")}
        </a>
        <button type="button" onClick={() => setCustomising(true)} className="press inline-flex items-center gap-2 min-h-[44px] px-5 rounded-full text-[14px] font-semibold cursor-pointer" style={{ border: "1px solid var(--border)", background: "var(--surface)", color: "var(--text)" }}>
          <SlidersHorizontal size={16} aria-hidden="true" />
          {t("customise")}
        </button>
      </div>

      <AiSummary key={`${range}-${end}-${settings.compare}`} facts={facts} days={range} compare={settings.compare} target={target} locale={locale} />

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[1fr_1.15fr] items-start">
        <section aria-labelledby="radar-title" className="rounded-3xl p-5 sm:p-6 grid gap-3" style={card}>
          <div className="flex justify-between items-baseline gap-3 flex-wrap">
            <h2 id="radar-title" className="font-display text-[20px]">{t("shape")}</h2>
            <div role="group" aria-label={t("savedViews")} className="flex gap-1.5 flex-wrap">
              {Object.entries(PRESET_VIEWS).map(([k, s]) => (
                <button key={k} type="button" aria-pressed={settings.view === k} onClick={() => update({ spokes: s, view: k })} className={`pill min-h-[32px] px-3 rounded-full text-[12px] font-semibold cursor-pointer ${settings.view === k ? "pill-active" : ""}`} style={settings.view === k ? undefined : { border: "1px solid var(--border)" }}>
                  {t(`views.${k}`)}
                </button>
              ))}
            </div>
          </div>
          {spokes.length < 3 ? (
            <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("needThree")}</p>
          ) : (
            <Radar labels={spokes.map((id) => ({ id, text: t(`metrics.${id}`) }))} series={radarSeries} picked={picked} onPick={pick} />
          )}
          <ul className="list-none m-0 p-0 flex flex-wrap gap-3.5 text-[13px]" style={{ color: "var(--text-dim)" }}>
            {[...radarSeries].reverse().map((s) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span aria-hidden="true" style={{ width: 18, height: 0, borderTop: `${s.dash ? 2 : 3}px ${s.dash ? "dashed" : "solid"} ${s.stroke}` }} />
                {s.label}
              </li>
            ))}
          </ul>
          <p className="text-[13px] font-semibold m-0" style={{ color: "var(--accent-text)" }}>{picked.length === 1 ? t("pickOneMore", { metric: t(`metrics.${picked[0]}`) }) : t("tip")}</p>
          <p className="text-[12px] m-0" style={{ color: "var(--text-muted)" }}>{t("radarNote")}</p>
        </section>

        <section aria-labelledby="changes-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <div className="flex justify-between items-baseline gap-3">
            <h2 id="changes-title" className="font-display text-[20px]">{t("biggest")}</h2>
            <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{t(`compareShort.${settings.compare}`, { n: range })}</span>
          </div>
          {changes.length === 0 ? (
            <p className="text-[14px] mt-3" style={{ color: "var(--text-dim)" }}>{t("noChanges")}</p>
          ) : (
            <ul className="list-none m-0 mt-2 p-0">
              {changes.map(({ m, value, ch, spark }) => {
                const pct = Math.round(ch!.pct);
                const tone = ch!.good == null ? "neutral" : ch!.good ? "good" : "bad";
                const unit = m.perWeek ? t("perWeek", { unit: m.unit }) : m.unit;
                return (
                  <li key={m.id} className="trend-row grid items-center gap-3 py-3" style={{ borderTop: "1px solid var(--border)" }}>
                    <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: GROUP_COLORS[m.group] }} />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-semibold truncate">{t(`metrics.${m.id}`)}</span>
                      <span className="block text-[12px]" style={{ color: "var(--text-muted)" }}>{t(`groups.${m.group}`)}{m.id === "weight" && target != null ? ` · ${t("targetKg", { kg: target })}` : ""}</span>
                    </span>
                    <span className="text-right whitespace-nowrap"><span className="font-numeric text-[20px]">{fmtValue(m, value!)}</span> <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{unit}</span></span>
                    <span className="hidden sm:block"><MiniSpark values={spark} color={GROUP_COLORS[m.group]} /></span>
                    <span className="justify-self-end text-[12px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap" style={tone === "good" ? { background: "color-mix(in srgb, var(--good-text) 14%, transparent)", color: "var(--good-text)" } : tone === "bad" ? { background: "color-mix(in srgb, var(--bad-text) 14%, transparent)", color: "var(--bad-text)" } : { background: "var(--surface-light)", color: "var(--text-dim)" }}>
                      <span className="sr-only">{t(`tone.${tone}`)} </span>
                      {m.id === "weight" ? `${ch!.diff >= 0 ? "+" : "−"}${Math.abs(ch!.diff).toFixed(1)} kg` : `${pct >= 0 ? "+" : "−"}${Math.abs(pct)}%`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="text-[12px] mt-3 m-0" style={{ color: "var(--text-muted)" }}>{t("changesNote")}</p>
        </section>
      </div>

      <Explorer series={series} x={ex[0]} y={ex[1]} setX={(v) => setEx([v, ex[1]])} setY={(v) => setEx([ex[0], v])} end={end} />

      <CustomiseDialog open={customising} onClose={() => setCustomising(false)} settings={settings} update={update} available={available} />
    </div>
  );
}

function MiniSpark({ values, color }: { values: (number | null)[]; color: string }) {
  const v = values.map((x, i) => [i, x] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (v.length < 2) return <span aria-hidden="true" />;
  const lo = Math.min(...v.map((p) => p[1]));
  const hi = Math.max(...v.map((p) => p[1]));
  const pts = v.map(([i, y]) => `${((i / (values.length - 1)) * 80).toFixed(1)},${(22 - ((y - lo) / (hi - lo || 1)) * 18).toFixed(1)}`).join(" ");
  return (
    <svg width="80" height="24" viewBox="0 0 80 24" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

type Fact = { id: string; value: number; cmp: number | null };

function AiSummary({ facts, days, compare, target, locale }: { facts: Fact[]; days: number; compare: CompareWith; target: number | null; locale: string }) {
  const t = useTranslations("trends.ai");
  const [state, setState] = useState<{ status: "idle" | "loading" | "done" | "error"; text?: string; at?: Date; reason?: string }>({ status: "idle" });
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<{ q: string; text: string } | null>(null);
  const [asking, setAsking] = useState(false);

  async function run(extra: { question?: string; fresh?: boolean }) {
    const r = await fetch("/api/trends-summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale, days, compare, rows: facts, target, ...extra }) }).catch(() => null);
    return r?.ok ? ((await r.json()) as { text?: string; reason?: string }) : { reason: "error" };
  }
  async function summarise(fresh = false) {
    setState({ status: "loading" });
    const d = await run({ fresh });
    setState(d.text ? { status: "done", text: d.text, at: new Date() } : { status: "error", reason: d.reason });
  }
  async function ask(q: string) {
    if (!q.trim()) return;
    setAsking(true);
    const d = await run({ question: q });
    setAsking(false);
    setAnswer({ q, text: d.text ?? t(`reason.${d.reason === "no-binding" || d.reason === "rate-limited" || d.reason === "not-enough-data" ? d.reason : "error"}`) });
    setQuestion("");
  }
  const [headline, ...rest] = (state.text ?? "").split("\n").filter(Boolean);
  const body = rest.filter((l) => !/^try:/i.test(l.trim())).join(" ");
  const tip = rest.find((l) => /^try:/i.test(l.trim()));

  return (
    <section aria-labelledby="ai-title" className="hero-card rounded-3xl p-6 sm:p-7 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="relative grid gap-3 content-start">
        <div className="flex justify-between items-center gap-3 flex-wrap">
          <h2 id="ai-title" className="eyebrow" style={{ color: "#c6f432" }}>{state.status === "done" ? t("eyebrowDone", { n: days }) : t("eyebrow")}</h2>
          {state.status === "done" && (
            <span className="flex items-center gap-2.5 text-[12px]" style={{ color: "rgba(255,255,255,0.7)" }}>
              {t("written", { time: state.at!.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) })}
              <button type="button" onClick={() => summarise(true)} className="min-h-[32px] px-3 rounded-full text-[12px] font-semibold cursor-pointer" style={{ border: "1px solid rgba(255,255,255,0.3)", color: "#fff" }}>{t("rewrite")}</button>
            </span>
          )}
        </div>
        <div aria-live="polite" className="grid gap-3">
          {state.status === "idle" && (
            <>
              <p className="font-display text-[24px] leading-snug m-0">{t("prompt", { n: days })}</p>
              <p className="text-[14px] leading-relaxed m-0" style={{ color: "rgba(255,255,255,0.8)" }}>{t("promptBody")}</p>
            </>
          )}
          {state.status === "loading" && <p className="text-[15px] m-0" style={{ color: "rgba(255,255,255,0.84)" }}>{t("loading")}</p>}
          {state.status === "error" && <p className="text-[15px] m-0" style={{ color: "rgba(255,255,255,0.84)" }}>{t(`reason.${state.reason === "no-binding" || state.reason === "rate-limited" || state.reason === "not-enough-data" ? state.reason : "error"}`)}</p>}
          {state.status === "done" && (
            <>
              <p className="font-display text-[24px] sm:text-[26px] leading-snug m-0">{headline}</p>
              {body && <p className="text-[15px] leading-relaxed m-0" style={{ color: "rgba(255,255,255,0.84)" }}>{body}</p>}
              {tip && <p className="text-[14px] m-0 rounded-2xl px-4 py-2.5 w-fit" style={{ background: "rgba(255,255,255,0.09)", border: "1px solid rgba(255,255,255,0.14)" }}>{tip}</p>}
              <p className="text-[12px] m-0" style={{ color: "rgba(255,255,255,0.6)" }}>{t("note")}</p>
            </>
          )}
        </div>
      </div>
      <div className="relative grid gap-2.5 content-end">
        {state.status !== "done" ? (
          <button type="button" disabled={state.status === "loading" || facts.length < 3} onClick={() => summarise()} className="press inline-flex items-center gap-2 min-h-[48px] px-6 rounded-full text-[15px] font-bold cursor-pointer w-fit disabled:opacity-60" style={{ background: "#c6f432", color: "#16202a" }}>
            <Sparkles size={18} aria-hidden="true" />
            {t("button", { n: days })}
          </button>
        ) : (
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
            <label htmlFor="ask-trends" className="text-[13px] font-semibold" style={{ color: "rgba(255,255,255,0.82)" }}>{t("askLabel", { n: days })}</label>
            <input id="ask-trends" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} placeholder={t("askPlaceholder")} className="min-h-[48px] rounded-2xl px-4 text-[15px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.22)", color: "#fff" }} />
            <div className="flex gap-2 flex-wrap">
              {(["q1", "q2"] as const).map((k) => (
                <button key={k} type="button" disabled={asking} onClick={() => ask(t(`examples.${k}`))} className="min-h-[36px] px-3 rounded-full text-[13px] cursor-pointer" style={{ border: "1px solid rgba(255,255,255,0.22)", color: "#fff" }}>{t(`examples.${k}`)}</button>
              ))}
            </div>
          </form>
        )}
        <div aria-live="polite">
          {asking && <p className="text-[14px] m-0" style={{ color: "rgba(255,255,255,0.8)" }}>{t("thinking")}</p>}
          {answer && !asking && (
            <div className="rounded-2xl p-3.5 mt-1" style={{ background: "rgba(255,255,255,0.07)" }}>
              <p className="text-[12px] font-semibold m-0" style={{ color: "rgba(255,255,255,0.7)" }}>{answer.q}</p>
              <p className="text-[14px] leading-relaxed m-0 mt-1">{answer.text}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
