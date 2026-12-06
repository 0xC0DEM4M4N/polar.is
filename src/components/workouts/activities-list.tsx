"use client";

import { useMemo, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { SportIcon } from "@/components/workouts/sport-icon";
import { PrBadge } from "@/components/workouts/session-records";
import { prBadges, type PrBadge as PrBadgeT } from "@/lib/records";
import { useFactText } from "@/components/workouts/use-fact-text";
import { compareWithHistory, headlineFact } from "@/lib/workout-analysis";
import {
  avgSpeedKmh,
  fmtDistance,
  fmtDuration,
  fmtPace,
  paceSec,
  paceUnit,
  sportLabel,
  usesPace,
  type SportFamily,
  type Workout,
} from "@/lib/workouts";

const PAGE = 30;
const FAMILY_ORDER: SportFamily[] = ["run", "ride", "swim", "walk", "strength", "other"];
const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/** Every Polar training session, newest first, grouped by month. */
export function ActivitiesList() {
  const t = useTranslations("activities");
  const format = useFormatter();
  const { workouts, isDemo, summaries } = useDashboard();
  const badges = useMemo(() => prBadges(workouts, summaries), [workouts, summaries]);
  const [family, setFamily] = useState<SportFamily | "all">("all");
  const [shown, setShown] = useState(PAGE);

  const families = FAMILY_ORDER.filter((f) => workouts.some((w) => w.family === f));
  const filtered = family === "all" ? workouts : workouts.filter((w) => w.family === family);
  const visible = filtered.slice(0, shown);

  // Last-30-days totals for whatever's filtered.
  const since = new Date();
  since.setDate(since.getDate() - 30);
  const recent = filtered.filter((w) => w.startTime >= since.toISOString().slice(0, 19));
  const totalSec = recent.reduce((a, w) => a + w.durationSec, 0);
  const totalKm = recent.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 1000;
  const totalLoad = recent.reduce((a, w) => a + (w.trainingLoad ?? 0), 0);

  const months = useMemo(() => {
    const groups: { key: string; items: Workout[] }[] = [];
    for (const w of visible) {
      const key = w.startTime.slice(0, 7);
      const g = groups[groups.length - 1];
      if (g && g.key === key) g.items.push(w);
      else groups.push({ key, items: [w] });
    }
    return groups;
  }, [visible]);

  if (!workouts.length) {
    return (
      <div className="rounded-3xl p-8 max-w-[640px]" style={card}>
        <h2 className="font-display text-[20px] mb-2" style={{ color: "var(--text)" }}>{t("empty.title")}</h2>
        <p className="text-[15px] leading-relaxed" style={{ color: "var(--text-dim)" }}>{t("empty.body")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3.5 grid-cols-2 lg:grid-cols-4">
        <Total label={t("totals.sessions")} value={String(recent.length)} />
        <Total label={t("totals.time")} value={`${Math.floor(totalSec / 3600)}h ${Math.round((totalSec % 3600) / 60)}m`} />
        <Total label={t("totals.distance")} value={totalKm.toFixed(1)} unit="km" />
        <Total label={t("totals.load")} value={String(Math.round(totalLoad))} />
      </div>
      <p className="text-[13px] -mt-3" style={{ color: "var(--text-muted)" }}>{t("totals.note")}</p>

      {families.length > 1 && (
        <div role="group" aria-label={t("filter")} className="segmented flex-wrap">
          {(["all", ...families] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={family === f}
              onClick={() => {
                setFamily(f);
                setShown(PAGE);
              }}
              className={`pill min-h-[36px] px-4 rounded-full text-[13px] cursor-pointer ${family === f ? "pill-active" : ""}`}
            >
              {t(`families.${f}`)}
            </button>
          ))}
        </div>
      )}

      {months.map((m) => {
        const km = m.items.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 1000;
        return (
          <section key={m.key} aria-labelledby={`m-${m.key}`}>
            <h2 id={`m-${m.key}`} className="flex items-baseline gap-3 flex-wrap mb-3">
              <span className="font-display text-[20px]" style={{ color: "var(--text)" }}>
                {format.dateTime(new Date(m.key + "-15T12:00:00"), { month: "long", year: "numeric" })}
              </span>
              <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
                {t("monthSummary", { count: m.items.length, km: km.toFixed(1) })}
              </span>
            </h2>
            <ul className="grid gap-2.5 list-none p-0 m-0">
              {m.items.map((w) => (
                <li key={w.id}>
                  <ActivityRow w={w} all={workouts} badges={badges.get(w.id) ?? []} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {shown < filtered.length && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="press min-h-[44px] px-5 rounded-full text-[14px] font-semibold cursor-pointer"
          style={{ color: "var(--text)", border: "1px solid var(--border)", background: "var(--surface)" }}
        >
          {t("showMore", { count: Math.min(PAGE, filtered.length - shown) })}
        </button>
      )}

      {isDemo && <p className="text-[13px]" style={{ color: "var(--text-muted)" }}>{t("demoNote")}</p>}
    </div>
  );
}

function Total({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-2xl p-4" style={card}>
      <div className="eyebrow" style={{ color: "var(--text-dim)" }}>{label}</div>
      <div className="font-numeric text-[26px] mt-1.5" style={{ color: "var(--text)" }}>
        {value}
        {unit && <span className="ml-1 text-[13px] font-medium not-italic" style={{ color: "var(--text-dim)", fontStretch: "100%" }}>{unit}</span>}
      </div>
    </div>
  );
}

function ActivityRow({ w, all, badges }: { w: Workout; all: Workout[]; badges: PrBadgeT[] }) {
  const t = useTranslations("activities");
  const format = useFormatter();
  const factText = useFactText();
  const label = sportLabel(w);
  const headline = headlineFact(compareWithHistory(w, all));
  const pace = paceSec(w);
  const speed = avgSpeedKmh(w);
  const when = new Date(w.startTime);

  const metrics: { label: string; value: string }[] = [];
  if (w.distanceM) metrics.push({ label: t("stats.distance"), value: fmtDistance(w.distanceM, w.family) });
  metrics.push({ label: t("stats.duration"), value: fmtDuration(w.durationSec) });
  if (usesPace(w.family) && pace) metrics.push({ label: t("stats.pace"), value: `${fmtPace(pace)} ${paceUnit(w.family)}` });
  else if (w.family === "ride" && speed) metrics.push({ label: t("stats.speed"), value: `${speed.toFixed(1)} km/h` });
  if (w.hrAvg) metrics.push({ label: t("stats.hrAvg"), value: `${w.hrAvg} bpm` });

  return (
    <Link
      href={`/dashboard/activities/${encodeURIComponent(w.id)}`}
      className="card-hover flex items-center gap-4 rounded-[20px] p-4 no-underline"
      style={{ ...card, color: "var(--text)" }}
    >
      <SportIcon family={w.family} />
      <span className="flex-1 min-w-0 grid gap-1.5">
        <span className="flex items-baseline gap-x-3 gap-y-0.5 flex-wrap">
          <span className="text-[16px] font-bold">{label}</span>
          <span className="text-[13px]" style={{ color: "var(--text-muted)" }}>
            {format.dateTime(when, { weekday: "short", day: "numeric", month: "short" })} ·{" "}
            {format.dateTime(when, { hour: "2-digit", minute: "2-digit" })}
          </span>
        </span>
        <span className="flex gap-x-5 gap-y-1 flex-wrap">
          {metrics.map((m) => (
            <span key={m.label} className="text-[13px]" style={{ color: "var(--text-dim)" }}>
              <span className="sr-only">{m.label}: </span>
              <span className="font-numeric text-[15px]" style={{ color: "var(--text)" }}>{m.value}</span>
            </span>
          ))}
        </span>
        <span className="flex gap-1.5 flex-wrap">
        {badges.slice(0, 2).map((b) => (
          <PrBadge key={b.metres} rank={b.rank} metres={b.metres} />
        ))}
        {headline && (
          <span
            className="text-[12px] font-bold px-2.5 py-0.5 rounded-full"
            style={{ background: "var(--surface-light)", color: headline.tone === "good" ? "var(--good-text)" : "var(--text-dim)" }}
          >
            {factText(headline, label)}
          </span>
        )}
        </span>
      </span>
      <ChevronRight size={18} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
    </Link>
  );
}
