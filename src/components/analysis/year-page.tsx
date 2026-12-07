"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { SPORT_COLORS, SPORT_ICONS } from "@/components/workouts/sport-icon";
import { useRouteOverview } from "@/hooks/use-route-overview";
import { coreBounds, fitView, type RouteLine } from "@/lib/route-overview";
import { shiftDay } from "@/lib/hrv-drivers";
import { VOLT } from "@/lib/metric-colors";
import type { SportFamily, Workout } from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const LEVELS = ["var(--surface-light)", "#c6f43240", "#c6f43280", "#c6f432c0", "#c6f432"];

export function YearPage() {
  const t = useTranslations("year");
  const tr = useTranslations("records");
  const { workouts, isDemo } = useDashboard();
  const years = useMemo(() => [...new Set(workouts.map((w) => w.startTime.slice(0, 4)))].sort().reverse(), [workouts]);
  const [year, setYear] = useState<string | null>(null);
  const current = year && years.includes(year) ? year : years[0];
  const inYear = useMemo(() => workouts.filter((w) => w.startTime.startsWith(current ?? "")), [workouts, current]);
  const routes = useRouteOverview(isDemo, workouts);

  if (!current) {
    return <div className="rounded-3xl p-8 max-w-[640px]" style={card}><p className="text-[15px]" style={{ color: "var(--text-dim)" }}>{t("empty")}</p></div>;
  }

  const totals = (ws: Workout[]) => ({
    sessions: ws.length,
    km: Math.round(ws.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 1000),
    hours: Math.round(ws.reduce((a, w) => a + w.durationSec, 0) / 3600),
    days: new Set(ws.map((w) => w.startTime.slice(0, 10))).size,
  });
  const y = totals(inYear);
  const all = totals(workouts);
  const byFamily = new Map<SportFamily, Workout[]>();
  inYear.forEach((w) => byFamily.set(w.family, [...(byFamily.get(w.family) ?? []), w]));
  const families = [...byFamily.entries()].sort((a, b) => b[1].length - a[1].length);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 flex-wrap">
        <label htmlFor="year-select" className="eyebrow" style={{ color: "var(--text-muted)" }}>{t("year")}</label>
        <select id="year-select" value={current} onChange={(e) => setYear(e.target.value)} className="min-h-[40px] rounded-full px-4 text-[14px] font-semibold cursor-pointer" style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}>
          {years.map((yy) => <option key={yy} value={yy}>{yy}</option>)}
        </select>
      </div>

      <section aria-labelledby="year-hero" className="hero-card rounded-3xl p-6 sm:p-7">
        <div className="relative">
          <h2 id="year-hero" className="eyebrow" style={{ color: VOLT }}>{t("inSport", { year: current })}</h2>
          <dl className="mt-4 grid gap-3 grid-cols-2 sm:grid-cols-4">
            {([["sessions", y.sessions, ""], ["distance", y.km, "km"], ["time", y.hours, "h"], ["activeDays", y.days, ""]] as const).map(([k, v, u]) => (
              <div key={k} className="rounded-2xl px-4 py-3.5" style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.1)" }}>
                <dt className="text-[13px]" style={{ color: "rgba(255,255,255,0.76)" }}>{t(k)}</dt>
                <dd className="m-0"><span className="font-numeric text-[28px]">{v.toLocaleString()}</span>{u && <span className="text-[13px] ml-1" style={{ color: "rgba(255,255,255,0.76)" }}>{u}</span>}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[13px]" style={{ color: "rgba(255,255,255,0.72)" }}>
            {t("lifetime", { sessions: all.sessions.toLocaleString(), km: all.km.toLocaleString(), hours: all.hours.toLocaleString() })}
          </p>
        </div>
      </section>

      <Calendar year={current} workouts={inYear} />

      {families.length > 0 && (
        <section aria-labelledby="sports-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="sports-title" className="font-display text-[18px] mb-3.5" style={{ color: "var(--text)" }}>{t("bySport")}</h2>
          <ul className="grid gap-2.5 list-none p-0 m-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {families.map(([f, ws]) => {
              const Icon = SPORT_ICONS[f];
              const s = totals(ws);
              return (
                <li key={f} className="flex items-center gap-3 rounded-2xl px-3.5 py-3" style={{ background: "var(--surface-light)" }}>
                  <span aria-hidden="true" className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0" style={{ background: SPORT_COLORS[f] }}><Icon size={17} /></span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold" style={{ color: "var(--text)" }}>{tr(`families.${f}`)}</span>
                    <span className="block text-[12px]" style={{ color: "var(--text-muted)" }}>{t("sportLine", { sessions: s.sessions, km: s.km, hours: s.hours })}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Heatmap routes={routes?.filter((r) => r.date.startsWith(current)) ?? null} year={current} />
    </div>
  );
}

function Calendar({ year, workouts }: { year: string; workouts: Workout[] }) {
  const t = useTranslations("year");
  const format = useFormatter();
  const byDay = new Map<string, { load: number; n: number; min: number }>();
  workouts.forEach((w) => {
    const d = w.startTime.slice(0, 10);
    const e = byDay.get(d) ?? { load: 0, n: 0, min: 0 };
    byDay.set(d, { load: e.load + (w.trainingLoad ?? 0), n: e.n + 1, min: e.min + w.durationSec / 60 });
  });
  // Intensity from training load, or minutes where a session has no load.
  const score = (d: { load: number; min: number }) => d.load || d.min;
  const scores = [...byDay.values()].map(score).sort((a, b) => a - b);
  const q = (p: number) => scores[Math.floor(p * (scores.length - 1))] ?? 0;
  const cuts = [q(0.25), q(0.5), q(0.75)];
  const level = (d?: { load: number; min: number }) => (!d ? 0 : 1 + cuts.filter((c) => score(d) > c).length);

  // Weeks start on Monday, columns are weeks.
  const first = `${year}-01-01`;
  const dow = (new Date(first + "T12:00:00").getDay() + 6) % 7;
  let d = shiftDay(first, -dow);
  const weeks: string[][] = [];
  while (d <= `${year}-12-31`) {
    const wk: string[] = [];
    for (let i = 0; i < 7; i++) {
      wk.push(d);
      d = shiftDay(d, 1);
    }
    weeks.push(wk);
  }
  const today = new Date().toISOString().slice(0, 10);
  const label = (day: string) => {
    const e = byDay.get(day);
    const date = format.dateTime(new Date(day + "T12:00:00"), { weekday: "short", day: "numeric", month: "short" });
    return e ? t("dayLabel", { date, n: e.n, min: Math.round(e.min) }) : t("dayRest", { date });
  };

  return (
    <section aria-labelledby="cal-title" className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 id="cal-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("calendarTitle")}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("calendarSub")}</p>
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-flow-col gap-[3px] w-max" style={{ gridTemplateRows: "repeat(7, 13px)" }} role="list" aria-label={t("calendarAria", { year })}>
          {weeks.flat().map((day) => {
            const out = !day.startsWith(year) || day > today;
            const e = byDay.get(day);
            return (
              <span
                key={day}
                role="listitem"
                title={out ? undefined : label(day)}
                aria-label={out ? undefined : label(day)}
                aria-hidden={out || undefined}
                className="w-[13px] h-[13px] rounded-[3px]"
                style={{ background: out ? "transparent" : LEVELS[level(e)], outline: day === today ? "1.5px solid var(--text)" : undefined }}
              />
            );
          })}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[12px]" style={{ color: "var(--text-muted)" }} aria-hidden="true">
        {t("less")}
        {LEVELS.map((c) => <span key={c} className="w-[13px] h-[13px] rounded-[3px]" style={{ background: c, border: "1px solid var(--border)" }} />)}
        {t("more")}
      </div>
    </section>
  );
}

function Heatmap({ routes, year }: { routes: RouteLine[] | null; year: string }) {
  const t = useTranslations("year");
  const bounds = routes && routes.length ? coreBounds(routes) : null;
  const view = useMemo(() => (bounds ? fitView(bounds) : null), [bounds?.n, bounds?.s, bounds?.e, bounds?.w]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section aria-labelledby="heat-title" className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 id="heat-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("heatTitle")}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("heatSub")}</p>
      {routes == null ? (
        <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("heatLoading")}</p>
      ) : !view ? (
        <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("heatEmpty")}</p>
      ) : (
        <>
          <div className="osm-map heat-map relative w-full overflow-hidden rounded-2xl" style={{ aspectRatio: `${view.W} / ${view.H}`, background: "#141c22" }}>
            {view.tiles.map((tile) => (
              // eslint-disable-next-line @next/next/no-img-element -- third-party map tiles, positioned by hand
              <img key={tile.key} src={tile.src} alt="" loading="lazy" decoding="async" draggable={false} className="heat-tile absolute select-none pointer-events-none"
                style={{ left: `${(tile.left / view.W) * 100}%`, top: `${(tile.top / view.H) * 100}%`, width: `calc(${(tile.size / view.W) * 100}% + 0.5px)`, height: `calc(${(tile.size / view.H) * 100}% + 0.5px)` }} />
            ))}
            <svg viewBox={`0 0 ${view.W} ${view.H}`} className="absolute inset-0 w-full h-full" role="img" aria-label={t("heatAria", { n: routes.length, year })}>
              {/* Many faint lines: where they overlap, the colour builds up, like a heatmap. */}
              <g style={{ mixBlendMode: "screen" }}>
                {routes.map((r) => (
                  <polyline key={r.id} points={r.pts.map(([la, lo]) => { const p = view.project(la, lo); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ")} fill="none" stroke="#ff7a1a" strokeOpacity={0.35} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
              </g>
            </svg>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="absolute bottom-0 right-0 px-1.5 py-0.5 text-[10px] rounded-tl-md no-underline" style={{ background: "rgba(255,255,255,0.85)", color: "#16202a" }}>
              © OpenStreetMap contributors<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
          <p className="text-[12px] mt-2.5" style={{ color: "var(--text-muted)" }}>
            {t("heatNote", { n: routes.length })} <Link href="/dashboard/activities" className="font-semibold" style={{ color: "var(--accent-text)" }}>{t("heatLink")}</Link>
          </p>
        </>
      )}
    </section>
  );
}
