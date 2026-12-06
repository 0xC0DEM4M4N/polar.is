"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight, Trophy } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { SyncNote } from "@/components/analysis/sync-note";
import { SportIcon } from "@/components/workouts/sport-icon";
import { METRIC_COLORS, VOLT } from "@/lib/metric-colors";
import { EFFORT_DISTANCES } from "@/lib/session-summary";
import { effortsByDistance, prBadges, routeGroups, type Effort } from "@/lib/records";
import { fmtDuration, fmtPace, sportLabel, type SportFamily } from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

export function distanceName(t: (k: string) => string, metres: number) {
  return t(`distances.${metres}`);
}

export function RecordsPage() {
  const t = useTranslations("records");
  const format = useFormatter();
  const { workouts, summaries } = useDashboard();
  const families = (Object.keys(EFFORT_DISTANCES) as SportFamily[]).filter((f) => workouts.some((w) => w.family === f && w.detailId && summaries[w.detailId]));
  const [family, setFamily] = useState<SportFamily>("run");
  const [compare, setCompare] = useState<"best" | "last">("best");
  const fam = families.includes(family) ? family : families[0];

  const efforts = useMemo(() => (fam ? effortsByDistance(fam, workouts, summaries) : {}), [fam, workouts, summaries]);
  const badges = useMemo(() => prBadges(workouts, summaries), [workouts, summaries]);
  const routes = useMemo(() => routeGroups(workouts, summaries), [workouts, summaries]);

  const since = new Date();
  since.setDate(since.getDate() - 90);
  const recentPrs = workouts
    .filter((w) => w.startTime >= since.toISOString().slice(0, 19))
    .flatMap((w) => (badges.get(w.id) ?? []).filter((b) => b.rank === 1).map((b) => ({ w, b })))
    .slice(0, 8);

  const day = (iso: string) => format.dateTime(new Date(iso), { day: "numeric", month: "short", year: "numeric" });

  if (!families.length) {
    return (
      <div className="space-y-5">
        <SyncNote />
        <div className="rounded-3xl p-8 max-w-[640px]" style={card}>
          <h2 className="font-display text-[20px] mb-2" style={{ color: "var(--text)" }}>{t("emptyTitle")}</h2>
          <p className="text-[15px] leading-relaxed" style={{ color: "var(--text-dim)" }}>{t("emptyBody")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <SyncNote />

      {families.length > 1 && (
        <div role="group" aria-label={t("sport")} className="segmented">
          {families.map((f) => (
            <button key={f} type="button" aria-pressed={fam === f} onClick={() => setFamily(f)} className={`pill min-h-[36px] px-4 rounded-full text-[13px] cursor-pointer ${fam === f ? "pill-active" : ""}`}>
              {t(`families.${f}`)}
            </button>
          ))}
        </div>
      )}

      <section aria-labelledby="best-title" className="rounded-3xl p-5 sm:p-6" style={card}>
        <h2 id="best-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("bestTitle")}</h2>
        <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("bestSub")}</p>
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          {(EFFORT_DISTANCES[fam] ?? []).map((m) => (
            <EffortCard key={m} metres={m} list={efforts[m] ?? []} day={day} />
          ))}
        </div>
      </section>

      <section aria-labelledby="prs-title" className="rounded-3xl p-5 sm:p-6" style={card}>
        <div className="flex items-center justify-between gap-3 flex-wrap mb-3.5">
          <h2 id="prs-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("recentTitle")}</h2>
          {recentPrs.length > 0 && (
            <div role="group" aria-label={t("compareLabel")} className="segmented">
              {(["best", "last"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={compare === c}
                  onClick={() => setCompare(c)}
                  className={`pill min-h-[32px] px-3.5 rounded-full text-[12px] cursor-pointer ${compare === c ? "pill-active" : ""}`}
                >
                  {t(`compare.${c}`)}
                </button>
              ))}
            </div>
          )}
        </div>
        {recentPrs.length === 0 ? (
          <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("recentEmpty")}</p>
        ) : (
          <ul className="grid gap-2.5 list-none p-0 m-0 grid-cols-1 md:grid-cols-2">
            {recentPrs.map(({ w, b }) => {
              const km = b.metres / 1000;
              const pace = w.family === "ride" ? `${(km / (b.sec / 3600)).toFixed(1)} km/h` : `${fmtPace(b.sec / km)} /km`;
              return (
                <li key={`${w.id}-${b.metres}`}>
                  <Link
                    href={`/dashboard/activities/${encodeURIComponent(w.id)}`}
                    aria-label={t("prAria", { distance: distanceName(t, b.metres), time: fmtDuration(b.sec), sport: sportLabel(w), date: day(w.startTime) })}
                    className="group flex items-center gap-3 rounded-2xl px-3.5 py-3 no-underline h-full transition-colors bg-[var(--surface-light)] border border-[var(--border)] hover:border-[var(--text-muted)]"
                  >
                    <span aria-hidden="true" className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0" style={{ background: VOLT, color: "#16202a" }}>
                      <Trophy size={17} strokeWidth={2.4} />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-[13px] font-bold" style={{ color: "var(--text)" }}>{distanceName(t, b.metres)}</span>
                        <span className="font-numeric text-[19px] leading-none" style={{ color: "var(--text)" }}>{fmtDuration(b.sec)}</span>
                        <span className="text-[12px]" style={{ color: "var(--text-dim)" }}>{pace}</span>
                      </span>
                      <span className="block text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
                        <span className="font-semibold" style={{ color: "var(--accent-text)" }}>{compare === "best"
                          ? t("prBeat", { gap: fmtDuration(b.prevBestSec - b.sec) })
                          : t("prBeatLast", { gap: fmtDuration(b.lastSec - b.sec), date: format.dateTime(new Date(b.lastDate), { day: "numeric", month: "short" }) })}</span>
                        {" · "}<span className="whitespace-nowrap">{sportLabel(w)} · {day(w.startTime)}</span>
                      </span>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" className="shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: "var(--text-muted)" }} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="routes-title" className="rounded-3xl p-5 sm:p-6" style={card}>
        <h2 id="routes-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("routesTitle")}</h2>
        <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("routesSub")}</p>
        {routes.length === 0 ? (
          <p className="text-[14px]" style={{ color: "var(--text-dim)" }}>{t("routesEmpty")}</p>
        ) : (
          <ul className="grid gap-3 list-none p-0 m-0 grid-cols-1 lg:grid-cols-2">
            {routes.slice(0, 8).map((g) => {
              const times = [...g.sessions].reverse().map((w) => w.durationSec);
              const best = g.sessions.reduce((a, w) => (w.durationSec < a.durationSec ? w : a));
              const latest = g.sessions[0];
              return (
                <li key={g.id} className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
                  <div className="flex items-center gap-3">
                    <SportIcon family={g.family} size={36} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-bold" style={{ color: "var(--text)" }}>{t("routeName", { km: (g.distM / 1000).toFixed(1), sport: t(`families.${g.family}`) })}</div>
                      <div className="text-[13px]" style={{ color: "var(--text-muted)" }}>{t("routeCount", { n: g.sessions.length })}</div>
                    </div>
                    <Spark values={times} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 m-0 text-[13px]">
                    <div>
                      <dt style={{ color: "var(--text-muted)" }}>{t("routeBest")}</dt>
                      <dd className="m-0">
                        <Link href={`/dashboard/activities/${encodeURIComponent(best.id)}`} className="font-numeric text-[17px] no-underline" style={{ color: "var(--good-text)" }}>{fmtDuration(best.durationSec)}</Link>
                        <span style={{ color: "var(--text-muted)" }}> · {day(best.startTime)}</span>
                      </dd>
                    </div>
                    <div>
                      <dt style={{ color: "var(--text-muted)" }}>{t("routeLatest")}</dt>
                      <dd className="m-0">
                        <Link href={`/dashboard/activities/${encodeURIComponent(latest.id)}`} className="font-numeric text-[17px] no-underline" style={{ color: "var(--text)" }}>{fmtDuration(latest.durationSec)}</Link>
                        <span style={{ color: "var(--text-muted)" }}> · {day(latest.startTime)}</span>
                      </dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function EffortCard({ metres, list, day }: { metres: number; list: Effort[]; day: (iso: string) => string }) {
  const t = useTranslations("records");
  const best = list[0];
  return (
    <div className="rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
      <div className="eyebrow" style={{ color: "var(--text-dim)" }}>{distanceName(t, metres)}</div>
      {best ? (
        <>
          <Link href={`/dashboard/activities/${encodeURIComponent(best.workout.id)}`} className="block no-underline mt-1.5">
            <span className="font-numeric text-[30px]" style={{ color: "var(--text)" }}>{fmtDuration(best.sec)}</span>
            <span className="block text-[13px]" style={{ color: "var(--text-dim)" }}>
              {fmtPace(best.sec / (metres / 1000))} /km · {day(best.workout.startTime)}
            </span>
          </Link>
          {list.length > 1 && (
            <ol className="mt-3 grid gap-1 list-none p-0 m-0 text-[13px]" start={2}>
              {list.slice(1, 3).map((e, i) => (
                <li key={e.workout.id}>
                  <Link href={`/dashboard/activities/${encodeURIComponent(e.workout.id)}`} className="flex justify-between gap-2 no-underline" style={{ color: "var(--text-dim)" }}>
                    <span>{i + 2}. {day(e.workout.startTime)}</span>
                    <span className="font-numeric" style={{ color: "var(--text)" }}>{fmtDuration(e.sec)}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </>
      ) : (
        <p className="text-[13px] mt-2" style={{ color: "var(--text-dim)" }}>{t("noEffort")}</p>
      )}
    </div>
  );
}

/** Times on a route, oldest to newest; higher on the line is quicker. */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 80},${4 + ((v - min) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 80 32" className="w-20 h-8 shrink-0" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={METRIC_COLORS.activity} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
