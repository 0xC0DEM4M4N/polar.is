"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Trophy } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { distanceName, Spark } from "@/components/analysis/records-page";
import { VOLT } from "@/lib/metric-colors";
import { prBadges, routeGroupOf, routeGroups } from "@/lib/records";
import { fmtDuration, fmtPace, type Workout } from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/** Best efforts inside this session, and how it compares on a route you repeat. */
export function SessionRecords({ workout }: { workout: Workout }) {
  const t = useTranslations("records");
  const format = useFormatter();
  const { workouts, summaries } = useDashboard();
  const summary = workout.detailId ? summaries[workout.detailId] : undefined;
  const badges = useMemo(() => prBadges(workouts, summaries), [workouts, summaries]);
  const group = useMemo(() => routeGroupOf(workout.id, routeGroups(workouts, summaries)), [workout.id, workouts, summaries]);
  const mine = badges.get(workout.id) ?? [];
  const efforts = summary ? Object.entries(summary.efforts).map(([m, sec]) => ({ metres: Number(m), sec })) : [];

  if (!efforts.length && !group) return null;

  const byTime = group ? [...group.sessions].sort((a, b) => a.durationSec - b.durationSec) : [];
  const rank = group ? byTime.findIndex((w) => w.id === workout.id) + 1 : 0;
  const best = byTime[0];

  return (
    <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
      {efforts.length > 0 && (
        <section aria-labelledby="efforts-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="efforts-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("effortsTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("effortsSub")}</p>
          <ul className="grid gap-2 list-none p-0 m-0">
            {efforts.map((e) => {
              const b = mine.find((x) => x.metres === e.metres);
              return (
                <li key={e.metres} className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: "var(--surface-light)" }}>
                  <span className="w-28 text-[14px] font-semibold" style={{ color: "var(--text)" }}>{distanceName(t, e.metres)}</span>
                  <span className="font-numeric text-[20px]" style={{ color: "var(--text)" }}>{fmtDuration(e.sec)}</span>
                  <span className="text-[13px] flex-1" style={{ color: "var(--text-dim)" }}>{fmtPace(e.sec / (e.metres / 1000))} /km</span>
                  {b && <PrBadge rank={b.rank} />}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {group && (
        <section aria-labelledby="route-rank-title" className="rounded-3xl p-5 sm:p-6" style={card}>
          <h2 id="route-rank-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("onRouteTitle")}</h2>
          <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>
            {t("routeName", { km: (group.distM / 1000).toFixed(1), sport: t(`families.${group.family}`) })} · {t("routeCount", { n: group.sessions.length })}
          </p>
          <div className="flex items-center gap-4">
            <p className="flex-1 text-[16px] leading-relaxed" style={{ color: "var(--text)" }}>
              {rank === 1 ? t("onRouteBest") : t("onRouteRank", { rank, n: group.sessions.length, gap: fmtDuration(workout.durationSec - best.durationSec) })}
            </p>
            <Spark values={[...group.sessions].reverse().map((w) => w.durationSec)} />
          </div>
          {rank !== 1 && (
            <p className="text-[13px] mt-2" style={{ color: "var(--text-dim)" }}>
              {t("onRouteBestWas")}{" "}
              <Link href={`/dashboard/activities/${encodeURIComponent(best.id)}`} className="font-semibold" style={{ color: "var(--accent-text)" }}>
                {fmtDuration(best.durationSec)} · {format.dateTime(new Date(best.startTime), { day: "numeric", month: "short", year: "numeric" })}
              </Link>
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export function PrBadge({ rank, metres }: { rank: 1 | 2 | 3; metres?: number }) {
  const t = useTranslations("records");
  const label = rank === 1 ? t("pr") : t("rank", { rank });
  return (
    <span
      className="inline-flex items-center gap-1 text-[12px] font-bold px-2.5 py-0.5 rounded-full shrink-0"
      style={rank === 1 ? { background: VOLT, color: "#16202a" } : { background: "var(--surface-light)", color: "var(--text-dim)", border: "1px solid var(--border)" }}
    >
      {rank === 1 && <Trophy size={12} strokeWidth={2.6} aria-hidden="true" />}
      {label}
      {metres != null && ` · ${distanceName(t, metres)}`}
    </span>
  );
}
