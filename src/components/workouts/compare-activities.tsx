"use client";

import { useMemo } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeft } from "lucide-react";
import { Link, useRouter } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { LineChart } from "@/components/charts/line-chart";
import { SportLoader } from "@/components/ui/sport-loader";
import { useWorkoutDetail } from "@/hooks/use-workout-detail";
import { routeGroupOf, routeGroups } from "@/lib/records";
import { SAMPLE, fmtDuration, fmtPace, paceSec, sportLabel, usesPace, type Workout, type WorkoutDetail } from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const A = "#FF7A1A";
const B = "#0EA5E9";

/** Two sessions side by side, with pace and heart rate lined up by distance. */
export function CompareActivities({ id, otherId }: { id: string; otherId: string | null }) {
  const t = useTranslations("compare");
  const format = useFormatter();
  const router = useRouter();
  const { workouts, summaries, isDemo } = useDashboard();
  const a = workouts.find((w) => w.id === id);
  const b = otherId ? workouts.find((w) => w.id === otherId) : undefined;
  const da = useWorkoutDetail(a?.detailId ?? null, isDemo);
  const db = useWorkoutDetail(b?.detailId ?? null, isDemo);

  // Same route first, then the same sport, most recent first.
  const candidates = useMemo(() => {
    if (!a) return { route: [] as Workout[], other: [] as Workout[] };
    const g = routeGroupOf(a.id, routeGroups(workouts, summaries));
    const route = (g?.sessions ?? []).filter((w) => w.id !== a.id);
    const ids = new Set(route.map((w) => w.id));
    const other = workouts.filter((w) => w.family === a.family && w.id !== a.id && !ids.has(w.id)).slice(0, 25);
    return { route, other };
  }, [a, workouts, summaries]);

  if (!a) return <div className="py-16 flex justify-center" role="status"><SportLoader size={56} /></div>;
  const day = (w: Workout) => format.dateTime(new Date(w.startTime.slice(0, 19)), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const optLabel = (w: Workout) => `${day(w)} · ${w.distanceM ? (w.distanceM / 1000).toFixed(1) + " km · " : ""}${fmtDuration(w.durationSec)}`;

  return (
    <div className="space-y-5">
      <Link href={`/dashboard/activities/${encodeURIComponent(a.id)}`} className="inline-flex items-center gap-1.5 min-h-[36px] text-[14px] font-semibold no-underline" style={{ color: "var(--text-dim)" }}>
        <ArrowLeft size={16} aria-hidden="true" />
        {t("back")}
      </Link>
      <h1 className="font-display text-[30px] sm:text-[38px]" style={{ color: "var(--text)" }}>{t("title")}</h1>

      <section className="rounded-3xl p-5 sm:p-6 grid gap-3 sm:grid-cols-2" style={card}>
        <Side color={A} label={t("this")} text={`${sportLabel(a)} · ${optLabel(a)}`} />
        <div>
          <label htmlFor="compare-with" className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--text-muted)" }}>
            <span aria-hidden="true" className="w-3 h-3 rounded-full" style={{ background: B }} />
            {t("with")}
          </label>
          <select
            id="compare-with"
            value={b?.id ?? ""}
            onChange={(e) => router.replace(`/dashboard/activities/${encodeURIComponent(a.id)}/compare?with=${encodeURIComponent(e.target.value)}`)}
            className="w-full min-h-[44px] rounded-xl px-3 text-[14px] cursor-pointer"
            style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
          >
            <option value="" disabled>{t("choose")}</option>
            {candidates.route.length > 0 && (
              <optgroup label={t("sameRoute")}>
                {candidates.route.map((w) => <option key={w.id} value={w.id}>{optLabel(w)}</option>)}
              </optgroup>
            )}
            <optgroup label={t("sameSport", { sport: sportLabel(a) })}>
              {candidates.other.map((w) => <option key={w.id} value={w.id}>{optLabel(w)}</option>)}
            </optgroup>
          </select>
        </div>
      </section>

      {b && <StatsTable a={a} b={b} />}

      {b && (da.status === "loading" || db.status === "loading") && (
        <div className="py-8 flex justify-center" role="status"><SportLoader size={48} /><span className="sr-only">{t("loading")}</span></div>
      )}
      {b && da.status === "ready" && db.status === "ready" && <AlignedCharts a={da.detail} b={db.detail} />}
      {b && (da.status === "unavailable" || db.status === "unavailable") && (
        <p className="rounded-2xl p-5 text-[14px]" style={{ ...card, color: "var(--text-dim)" }}>{t("noDetail")}</p>
      )}
    </div>
  );
}

function Side({ color, label, text }: { color: string; label: string; text: string }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider mb-1.5" style={{ color: "var(--text-muted)" }}>
        <span aria-hidden="true" className="w-3 h-3 rounded-full" style={{ background: color }} />
        {label}
      </div>
      <div className="min-h-[44px] flex items-center text-[14px] font-semibold" style={{ color: "var(--text)" }}>{text}</div>
    </div>
  );
}

function StatsTable({ a, b }: { a: Workout; b: Workout }) {
  const t = useTranslations("compare");
  const ts = useTranslations("activities.stats");
  const pace = usesPace(a.family);
  type Row = { label: string; a: number | null; b: number | null; fmt: (v: number) => string; lowerBetter?: boolean };
  const rows: Row[] = [
    { label: ts("distance"), a: a.distanceM, b: b.distanceM, fmt: (v) => `${(v / 1000).toFixed(2)} km` },
    { label: ts("duration"), a: a.durationSec, b: b.durationSec, fmt: fmtDuration, lowerBetter: true },
    pace
      ? { label: ts("pace"), a: paceSec(a), b: paceSec(b), fmt: (v) => `${fmtPace(v)} /km`, lowerBetter: true }
      : { label: ts("speed"), a: a.distanceM ? a.distanceM / a.durationSec * 3.6 : null, b: b.distanceM ? b.distanceM / b.durationSec * 3.6 : null, fmt: (v) => `${v.toFixed(1)} km/h` },
    { label: ts("hrAvg"), a: a.hrAvg, b: b.hrAvg, fmt: (v) => `${Math.round(v)} bpm`, lowerBetter: true },
    { label: ts("load"), a: a.trainingLoad, b: b.trainingLoad, fmt: (v) => String(Math.round(v)) },
  ];
  return (
    <section className="rounded-3xl p-5 sm:p-6 overflow-x-auto" style={card}>
      <table className="w-full text-[14px] border-collapse">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead>
          <tr className="text-left text-[12px] uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
            <th scope="col" className="py-2 font-bold"></th>
            <th scope="col" className="py-2 font-bold" style={{ color: A }}>{t("this")}</th>
            <th scope="col" className="py-2 font-bold" style={{ color: B }}>{t("other")}</th>
            <th scope="col" className="py-2 font-bold">{t("difference")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.filter((r) => r.a != null || r.b != null).map((r) => {
            const diff = r.a != null && r.b != null ? r.a - r.b : null;
            const better = diff == null || diff === 0 || r.label === ts("distance") || r.label === ts("load") ? null : r.lowerBetter ? diff < 0 : diff > 0;
            return (
              <tr key={r.label} style={{ borderTop: "1px solid var(--border)" }}>
                <th scope="row" className="py-2.5 text-left font-semibold" style={{ color: "var(--text-dim)" }}>{r.label}</th>
                <td className="py-2.5 font-numeric" style={{ color: "var(--text)" }}>{r.a != null ? r.fmt(r.a) : "—"}</td>
                <td className="py-2.5 font-numeric" style={{ color: "var(--text)" }}>{r.b != null ? r.fmt(r.b) : "—"}</td>
                <td className="py-2.5 font-semibold" style={{ color: better == null ? "var(--text-dim)" : better ? "var(--good-text)" : "var(--bad-text)" }}>
                  {diff == null ? "—" : diff === 0 ? t("same") : `${diff > 0 ? "+" : "−"}${r.fmt(Math.abs(diff))}`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Resample a session onto 100 m steps of distance, so two sessions line up. */
function byDistance(d: WorkoutDetail, type: number, step = 100): Map<number, number> {
  const dist = d.samples.find((s) => s.type === SAMPLE.DISTANCE);
  const val = d.samples.find((s) => s.type === type);
  const out = new Map<number, number>();
  if (!dist || !val) return out;
  const acc = new Map<number, number[]>();
  dist.data.forEach((m, i) => {
    const v = val.data[Math.round((i * dist.rate) / val.rate)];
    if (m == null || v == null || v <= 0) return;
    const k = Math.floor(m / step);
    acc.set(k, [...(acc.get(k) ?? []), v]);
  });
  acc.forEach((vs, k) => out.set(k, vs.reduce((x, y) => x + y, 0) / vs.length));
  return out;
}

function AlignedCharts({ a, b }: { a: WorkoutDetail; b: WorkoutDetail }) {
  const t = useTranslations("compare");
  const pace = usesPace(a.family);
  const smooth = (m: Map<number, number>, n: number) =>
    Array.from({ length: n }, (_, k) => {
      const w = [k - 2, k - 1, k, k + 1, k + 2].map((i) => m.get(i)).filter((x): x is number => x != null);
      return w.length ? w.reduce((x, y) => x + y, 0) / w.length : null;
    });
  const sa = byDistance(a, SAMPLE.SPEED);
  const sb = byDistance(b, SAMPLE.SPEED);
  const ha = byDistance(a, SAMPLE.HR);
  const hb = byDistance(b, SAMPLE.HR);
  const n = Math.max(0, ...[...sa.keys(), ...sb.keys(), ...ha.keys(), ...hb.keys()]) + 1;
  if (n < 5) return <p className="rounded-2xl p-5 text-[14px]" style={{ ...card, color: "var(--text-dim)" }}>{t("noDistance")}</p>;
  const labels = Array.from({ length: n }, (_, k) => ((k * 100) / 1000).toFixed(1));
  const speedVal = (v: number | null) => (v == null ? null : pace ? Math.round((60 / v) * 100) / 100 : Math.round(v * 10) / 10);

  return (
    <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
      <section className="rounded-3xl p-5 sm:p-6" style={card}>
        <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{pace ? t("paceTitle") : t("speedTitle")}</h2>
        <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{pace ? t("paceSub") : t("speedSub")}</p>
        <LineChart labels={labels} height={220} ariaLabel={t("paceAria")} datasets={[
          { label: t("this"), data: smooth(sa, n).map(speedVal), borderColor: A, borderWidth: 2, tension: 0.3, pointRadius: 0 },
          { label: t("other"), data: smooth(sb, n).map(speedVal), borderColor: B, borderWidth: 2, tension: 0.3, pointRadius: 0 },
        ]} />
      </section>
      <section className="rounded-3xl p-5 sm:p-6" style={card}>
        <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("hrTitle")}</h2>
        <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{t("hrSub")}</p>
        <LineChart labels={labels} height={220} ariaLabel={t("hrAria")} datasets={[
          { label: t("this"), data: smooth(ha, n).map((v) => (v == null ? null : Math.round(v))), borderColor: A, borderWidth: 2, tension: 0.3, pointRadius: 0 },
          { label: t("other"), data: smooth(hb, n).map((v) => (v == null ? null : Math.round(v))), borderColor: B, borderWidth: 2, tension: 0.3, pointRadius: 0 },
        ]} />
      </section>
    </div>
  );
}
