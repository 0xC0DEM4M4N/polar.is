"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { SyncNote } from "@/components/analysis/sync-note";
import { SPORT_COLORS, SPORT_ICONS } from "@/components/workouts/sport-icon";
import { distanceName } from "@/components/analysis/records-page";
import { VOLT } from "@/lib/metric-colors";
import { prBadges } from "@/lib/records";
import { monthFacts, monthsWithSessions, type MonthFacts } from "@/lib/month-recap";
import { sportLabel } from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

export function RecapPage() {
  const t = useTranslations("recap");
  const tr = useTranslations("records");
  const format = useFormatter();
  const locale = useLocale();
  const { workouts, summaries } = useDashboard();
  const months = useMemo(() => monthsWithSessions(workouts), [workouts]);
  const [month, setMonth] = useState<string | null>(null);
  // Early in a month there's little to recap, so open on the last full month.
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const fallback = months[0] === thisMonth && now.getDate() < 10 && months[1] ? months[1] : months[0];
  const current = month && months.includes(month) ? month : fallback;

  const badges = useMemo(() => prBadges(workouts, summaries), [workouts, summaries]);
  const facts = useMemo(() => (current ? monthFacts(current, workouts, badges, sportLabel) : null), [current, workouts, badges]);
  const story = useRecapStory(facts, locale);

  if (!facts) {
    return (
      <div className="rounded-3xl p-8 max-w-[640px]" style={card}>
        <p className="text-[15px]" style={{ color: "var(--text-dim)" }}>{t("empty")}</p>
      </div>
    );
  }

  const monthName = (m: string) => format.dateTime(new Date(m + "-15T12:00:00"), { month: "long", year: "numeric" });
  const inProgress = facts.month === thisMonth;
  const delta = (val: number, then: number | undefined) => {
    if (inProgress) return t("inProgress");
    if (then == null || then === 0) return null;
    const p = Math.round(((val - then) / then) * 100);
    return p === 0 ? t("same") : t("vsLast", { delta: `${p > 0 ? "+" : "−"}${Math.abs(p)}%` });
  };

  return (
    <div className="space-y-5">
      <SyncNote />
      <div className="flex items-center gap-3 flex-wrap">
        <label htmlFor="recap-month" className="eyebrow" style={{ color: "var(--text-muted)" }}>{t("month")}</label>
        <select
          id="recap-month"
          value={current}
          onChange={(e) => setMonth(e.target.value)}
          className="min-h-[40px] rounded-full px-4 text-[14px] font-semibold cursor-pointer"
          style={{ background: "var(--surface)", border: "1px solid var(--border)", color: "var(--text)" }}
        >
          {months.map((m) => (
            <option key={m} value={m}>{monthName(m)}</option>
          ))}
        </select>
      </div>

      <section aria-labelledby="story-title" className="hero-card rounded-3xl p-6 sm:p-7">
        <div className="relative">
          <h2 id="story-title" className="eyebrow flex items-center gap-2" style={{ color: VOLT }}>
            <Sparkles size={14} aria-hidden="true" />
            {t("storyTitle", { month: monthName(facts.month) })}
          </h2>
          <p aria-live="polite" className="mt-3 text-[17px] sm:text-[18px] leading-relaxed max-w-[64ch]" style={{ color: story ? "#ffffff" : "rgba(255,255,255,0.84)" }}>
            {story ?? t("storyFallback", { sessions: facts.sessions, km: facts.distanceKm, hours: facts.hours })}
          </p>
          {story && <p className="mt-3 text-[12px]" style={{ color: "rgba(255,255,255,0.7)" }}>{t("aiNote")}</p>}
        </div>
      </section>

      <dl className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <Stat label={t("sessions")} value={String(facts.sessions)} sub={delta(facts.sessions, facts.prev?.sessions)} />
        <Stat label={t("distance")} value={`${facts.distanceKm}`} unit="km" sub={delta(facts.distanceKm, facts.prev?.distanceKm)} />
        <Stat label={t("time")} value={`${facts.hours}`} unit="h" sub={delta(facts.hours, facts.prev?.hours)} />
        <Stat label={t("load")} value={String(facts.load)} />
      </dl>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        <section className="rounded-3xl p-5 sm:p-6 grid gap-4" style={card} aria-label={t("highlights")}>
          <Row label={t("biggestWeek")} value={facts.biggestWeek ? t("weekValue", { date: format.dateTime(new Date(facts.biggestWeek.start + "T12:00:00"), { day: "numeric", month: "short" }), km: facts.biggestWeek.distanceKm, hours: facts.biggestWeek.hours }) : "—"} />
          <Row
            label={t("longest")}
            value={
              facts.longest ? (
                <Link href={`/dashboard/activities/${encodeURIComponent(facts.longest.id)}`} className="no-underline" style={{ color: "var(--text)" }}>
                  {facts.longest.sport} · {facts.longest.distanceKm != null ? `${facts.longest.distanceKm} km · ` : ""}{facts.longest.minutes} min
                </Link>
              ) : "—"
            }
          />
          <Row label={t("streak")} value={facts.streakDays >= 2 ? t("streakValue", { n: facts.streakDays }) : "—"} />
          <Row label={t("prs")} value={facts.prs.length ? facts.prs.map((p) => `${tr(`families.${p.family}`)} ${distanceName(tr, p.metres)}`).join(" · ") : t("noPrs")} />
        </section>

        <SportMix mix={facts.mix} />
      </div>
    </div>
  );
}

function Stat({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string | null }) {
  return (
    <div className="rounded-2xl p-4" style={card}>
      <dt className="eyebrow" style={{ color: "var(--text-dim)" }}>{label}</dt>
      <dd className="m-0 mt-1.5">
        <span className="font-numeric text-[28px]" style={{ color: "var(--text)" }}>{value}</span>
        {unit && <span className="ml-1 text-[13px]" style={{ color: "var(--text-dim)" }}>{unit}</span>}
        {sub && <span className="block text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>{sub}</span>}
      </dd>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="eyebrow" style={{ color: "var(--text-muted)" }}>{label}</div>
      <div className="text-[15px] font-semibold mt-1" style={{ color: "var(--text)" }}>{value}</div>
    </div>
  );
}

/** The AI-worded month story, or null while loading / when unavailable. */
function useRecapStory(facts: MonthFacts | null, locale: string): string | null {
  const [text, setText] = useState<string | null>(null);
  const key = facts ? JSON.stringify({ locale, facts }) : "";
  useEffect(() => {
    setText(null);
    if (!facts) return;
    let cancelled = false;
    fetch("/api/monthly-recap", { method: "POST", headers: { "Content-Type": "application/json" }, body: key })
      .then((r) => r.json() as Promise<{ text?: string }>)
      .then((d) => !cancelled && d.text && setText(d.text))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return text;
}

function SportMix({ mix }: { mix: MonthFacts["mix"] }) {
  const t = useTranslations("recap");
  const tr = useTranslations("records");
  const total = mix.reduce((a, m) => a + m.hours, 0) || 1;
  const pct = (h: number) => Math.round((h / total) * 100);
  return (
    <section className="rounded-3xl p-5 sm:p-6" style={card} aria-labelledby="mix-title">
      <h2 id="mix-title" className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("mix")}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("mixSub")}</p>
      {/* One bar split by sport: the share of time is what the eye compares. */}
      <div className="flex h-4 rounded-full overflow-hidden gap-[3px]" aria-hidden="true">
        {mix.map((m) => (
          <span key={m.family} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(m.hours / total) * 100}%`, minWidth: 6, background: SPORT_COLORS[m.family] }} />
        ))}
      </div>
      <ul className="mt-4 grid gap-1 list-none p-0 m-0">
        {mix.map((m) => {
          const Icon = SPORT_ICONS[m.family];
          return (
            <li key={m.family} className="flex items-center gap-3 py-1.5">
              <span aria-hidden="true" className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white" style={{ background: SPORT_COLORS[m.family] }}>
                <Icon size={16} strokeWidth={2.3} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-semibold" style={{ color: "var(--text)" }}>{tr(`families.${m.family}`)}</span>
                <span className="block text-[12px]" style={{ color: "var(--text-muted)" }}>
                  {t("mixDetail", { sessions: m.sessions, hours: m.hours })}
                  {m.distanceKm > 0 && ` · ${m.distanceKm} km`}
                </span>
              </span>
              <span className="font-numeric text-[18px]" style={{ color: "var(--text)" }}>{pct(m.hours)}%</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
