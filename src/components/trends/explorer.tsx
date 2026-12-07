"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { LineChart } from "@/components/charts/line-chart";
import { shiftDay } from "@/lib/hrv-drivers";
import { daysIn, GROUP_COLORS, metricById, midSentence, pairs, regression, TREND_METRICS, type SeriesSet } from "@/lib/trends";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const NIGHT = new Set(["sleepH", "sleepScore", "hrv", "rhr", "recharge", "breathing"]);

/** "Does one thing move another?": any two metrics side by side. */
export function Explorer({ series, x, y, setX, setY, end }: { series: SeriesSet; x: string; y: string; setX: (v: string) => void; setY: (v: string) => void; end: string }) {
  const t = useTranslations("trends");
  const format = useFormatter();
  const [span, setSpan] = useState(90);
  const mx = metricById(x)!;
  const my = metricById(y)!;
  // A daytime thing (training, steps, relaxation) against a night-time one (HRV, sleep) lines up best with the next night.
  const lagDefault = !NIGHT.has(x) && NIGHT.has(y);
  const [lag, setLag] = useState<boolean | null>(null);
  const useLag = lag ?? lagDefault;
  const days = useMemo(() => daysIn({ from: shiftDay(end, -(span - 1)), to: end }), [end, span]);
  const sx = series[x] ?? new Map();
  const sy = series[y] ?? new Map();
  const fill = (id: string, s: Map<string, number>) => (metricById(id)?.perWeek ? (d: string) => s.get(d) ?? 0 : (d: string) => s.get(d));
  const fx = fill(x, sx);
  const fy = fill(y, sy);
  const pts = useMemo(() => {
    const X = new Map<string, number>();
    const Y = new Map<string, number>();
    for (const d of days) {
      const a = fx(d);
      if (a != null) X.set(d, a);
      const dd = useLag ? shiftDay(d, 1) : d;
      const b = fy(dd);
      if (b != null) Y.set(dd, b);
    }
    return pairs(X, Y, days, useLag);
  }, [days, fx, fy, useLag]);
  const reg = regression(pts);
  const name = (id: string) => t(`metrics.${id}`);

  // Scatter in SVG: one dot per day.
  const W = 600, H = 320, P = 44;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sxp = (v: number) => P + ((v - x0) / (x1 - x0 || 1)) * (W - P - 12);
  const syp = (v: number) => H - P + 8 - ((v - y0) / (y1 - y0 || 1)) * (H - P - 20);

  // Over time: each as % of its own average, so both fit one axis.
  const avg = (vals: (number | undefined)[]) => {
    const v = vals.filter((a): a is number => a != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 1;
  };
  const vx = days.map((d) => fx(d));
  const vy = days.map((d) => fy(useLag ? shiftDay(d, 1) : d));
  const ax = avg(vx);
  const ay = avg(vy);
  // A 7-day rolling average, so the two lines read as trends rather than daily noise.
  const roll = (vals: (number | undefined)[], base: number) =>
    vals.map((_, i) => {
      const win = vals.slice(Math.max(0, i - 6), i + 1).filter((v): v is number => v != null);
      return win.length >= 3 ? Math.round((win.reduce((a, b) => a + b, 0) / win.length / base) * 100) : null;
    });

  const select = (id: string, value: string, onChange: (v: string) => void, label: string) => (
    <label htmlFor={id} className="grid gap-1.5 text-[12px] font-bold tracking-wider uppercase" style={{ color: "var(--text-muted)" }}>
      {label}
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="min-h-[44px] rounded-xl px-3 text-[15px] font-semibold normal-case tracking-normal cursor-pointer" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>
        {TREND_METRICS.filter((m) => series[m.id]?.size).map((m) => (
          <option key={m.id} value={m.id}>{t(`metrics.${m.id}`)}</option>
        ))}
      </select>
    </label>
  );

  let summary = t("exNone");
  if (!reg) summary = t("exTooFew", { n: pts.length });
  else if (reg.strength !== "none") {
    // Scale "per one step" up to "per 1,000 steps" so the amount is readable.
    const k = [1, 10, 100, 1000, 10000].find((f) => Math.abs(reg.slope * f) >= 0.5) ?? 1;
    const per = t("perUnit", { k: k.toLocaleString(), unit: mx.unit || midSentence(name(x)) });
    summary = t("exFound", {
      x: midSentence(name(x)),
      y: midSentence(name(y)),
      dir: reg.slope > 0 ? "higher" : "lower",
      amount: Math.abs(reg.slope * k).toFixed(my.decimals || 1),
      unit: my.unit,
      per,
      when: useLag ? "next" : "same",
    });
  }

  return (
    <section id="explore" aria-labelledby="explore-title" className="grid gap-5 scroll-mt-24">
      <div>
        <h2 id="explore-title" className="font-display text-[28px] sm:text-[34px]" style={{ color: "var(--text)" }}>{t("exTitle")}</h2>
        <p className="text-[15px] mt-1" style={{ color: "var(--text-dim)" }}>{t("exSub")}</p>
      </div>
      <div className="grid gap-3.5 grid-cols-1 sm:grid-cols-3 items-end">
        {select("ex-x", x, setX, t("exThis"))}
        {select("ex-y", y, setY, t("exAgainst"))}
        <label htmlFor="ex-span" className="grid gap-1.5 text-[12px] font-bold tracking-wider uppercase" style={{ color: "var(--text-muted)" }}>
          {t("exOver")}
          <select id="ex-span" value={span} onChange={(e) => setSpan(Number(e.target.value))} className="min-h-[44px] rounded-xl px-3 text-[15px] font-semibold normal-case tracking-normal cursor-pointer" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>
            {[30, 90, 365].map((n) => <option key={n} value={n}>{t("lastDays", { n })}</option>)}
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2.5 text-[14px] cursor-pointer w-max" style={{ color: "var(--text-dim)" }}>
        <input type="checkbox" checked={useLag} onChange={(e) => setLag(e.target.checked)} className="w-4 h-4" style={{ accentColor: "var(--accent-text)" }} />
        {t("exLag", { y: midSentence(name(y)) })}
      </label>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="scatter-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h3 id="scatter-title" className="font-display text-[18px]">{t("exEachDay")}</h3>
          <p className="text-[13px] mt-0.5 mb-3" style={{ color: "var(--text-muted)" }}>{t("exEachDaySub")}</p>
          {pts.length < 3 ? (
            <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("exTooFew", { n: pts.length })}</p>
          ) : (
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("exScatterAria", { n: pts.length, x: name(x), y: name(y) })}>
              <line x1={P} y1={H - P + 8} x2={W - 8} y2={H - P + 8} stroke="var(--border)" />
              <line x1={P} y1={8} x2={P} y2={H - P + 8} stroke="var(--border)" />
              {[x0, (x0 + x1) / 2, x1].map((v, i) => <text key={i} x={sxp(v)} y={H - P + 26} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} fontSize="11" fill="var(--text-muted)">{v.toFixed(mx.decimals)}</text>)}
              {[y0, (y0 + y1) / 2, y1].map((v, i) => <text key={i} x={P - 6} y={syp(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">{v.toFixed(my.decimals)}</text>)}
              <text x={(W + P) / 2} y={H - 4} textAnchor="middle" fontSize="12" fill="var(--text-dim)">{name(x)}{mx.unit ? ` (${mx.unit})` : ""}</text>
              {pts.map(([a, b], i) => <circle key={i} cx={sxp(a)} cy={syp(b)} r={4.5} fill={GROUP_COLORS[my.group]} fillOpacity={0.55} />)}
              {reg && reg.strength !== "none" && (
                <line x1={sxp(x0)} y1={syp(reg.intercept + reg.slope * x0)} x2={sxp(x1)} y2={syp(reg.intercept + reg.slope * x1)} stroke="var(--text)" strokeWidth={2} strokeDasharray="6 4" />
              )}
            </svg>
          )}
        </section>
        <section aria-labelledby="ex-what" className="hero-card rounded-3xl p-6 grid gap-3 content-start">
          <h3 id="ex-what" className="eyebrow relative" style={{ color: "#c6f432" }}>{t("exWhat")}</h3>
          <p className="relative font-display text-[22px] leading-snug m-0">{reg ? t(`strength.${reg.strength}`) : t("strength.none")}</p>
          <p className="relative text-[15px] leading-relaxed m-0" style={{ color: "rgba(255,255,255,0.84)" }}>{summary}</p>
          <dl className="relative grid grid-cols-2 gap-2.5 m-0">
            <div className="rounded-2xl p-3" style={{ background: "rgba(255,255,255,0.07)" }}>
              <dt className="text-[12px]" style={{ color: "rgba(255,255,255,0.72)" }}>{t("exDays")}</dt>
              <dd className="m-0 font-numeric text-[22px]">{pts.length}</dd>
            </div>
            <div className="rounded-2xl p-3" style={{ background: "rgba(255,255,255,0.07)" }}>
              <dt className="text-[12px]" style={{ color: "rgba(255,255,255,0.72)" }}>{t("exR")}</dt>
              <dd className="m-0 font-numeric text-[22px]">{reg ? reg.r.toFixed(2) : "–"}</dd>
            </div>
          </dl>
          <p className="relative text-[12px] m-0" style={{ color: "rgba(255,255,255,0.65)" }}>{t("exNote")}</p>
        </section>
      </div>

      <section aria-labelledby="ex-time" className="rounded-3xl p-5 sm:p-6" style={card}>
        <h3 id="ex-time" className="font-display text-[18px]">{t("exOverTime")}</h3>
        <p className="text-[13px] mt-0.5 mb-3" style={{ color: "var(--text-muted)" }}>{t("exOverTimeSub")}</p>
        <LineChart
          labels={days.map((d) => format.dateTime(new Date(d + "T12:00:00"), { day: "numeric", month: "short" }))}
          datasets={[
            { label: name(x), data: roll(vx, ax), borderColor: GROUP_COLORS[mx.group], borderWidth: 2, tension: 0.3, pointRadius: 0 },
            { label: name(y) + (useLag ? ` (${t("nextDay")})` : ""), data: roll(vy, ay), borderColor: GROUP_COLORS[my.group] === GROUP_COLORS[mx.group] ? "#16202a" : GROUP_COLORS[my.group], borderWidth: 2, tension: 0.3, pointRadius: 0 },
          ]}
          height={220}
          ariaLabel={t("exTimeAria", { x: name(x), y: name(y), n: span })}
        />
      </section>
    </section>
  );
}
