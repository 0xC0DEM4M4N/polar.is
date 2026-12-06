"use client";

import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { SportIcon } from "@/components/workouts/sport-icon";
import { fmtDistance, fmtDuration, sportLabel } from "@/lib/workouts";

/** The latest few training sessions, each linking to its page, plus "See all". */
export function RecentWorkouts({ count = 4 }: { count?: number }) {
  const t = useTranslations("activities");
  const format = useFormatter();
  const { workouts } = useDashboard();
  const latest = workouts.slice(0, count);
  if (!latest.length) return null;

  return (
    <section aria-labelledby="recent-workouts-title" className="rounded-3xl p-6" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <h2 id="recent-workouts-title" className="font-display text-[20px]" style={{ color: "var(--text)" }}>{t("recent")}</h2>
        <Link href="/dashboard/activities" className="inline-flex items-center gap-1.5 min-h-[36px] text-[14px] font-semibold no-underline" style={{ color: "var(--accent-text)" }}>
          {t("seeAll")} <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>
      <ul className="grid gap-1 list-none p-0 m-0">
        {latest.map((w) => (
          <li key={w.id}>
            <Link
              href={`/dashboard/activities/${encodeURIComponent(w.id)}`}
              className="nav-item flex items-center gap-3.5 rounded-2xl p-2.5 -mx-2.5 no-underline"
            >
              <SportIcon family={w.family} size={36} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-bold" style={{ color: "var(--text)" }}>{sportLabel(w)}</span>
                <span className="block text-[13px]" style={{ color: "var(--text-muted)" }}>
                  {format.dateTime(new Date(w.startTime), { weekday: "short", day: "numeric", month: "short" })}
                </span>
              </span>
              <span className="font-numeric text-[15px] text-right" style={{ color: "var(--text)" }}>
                {w.distanceM ? fmtDistance(w.distanceM, w.family) : fmtDuration(w.durationSec)}
              </span>
              <ChevronRight size={16} aria-hidden="true" style={{ color: "var(--text-muted)" }} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
