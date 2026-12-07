"use client";

import { useMemo } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ArrowLeft, GitCompare, Sparkles } from "lucide-react";
import { Link } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { LineChart } from "@/components/charts/line-chart";
import { SportLoader } from "@/components/ui/sport-loader";
import { SportIcon } from "@/components/workouts/sport-icon";
import { useFactText } from "@/components/workouts/use-fact-text";
import { useActivityInsight } from "@/components/workouts/use-activity-insight";
import { useWorkoutDetail } from "@/hooks/use-workout-detail";
import { RouteMap } from "@/components/workouts/route-map";
import { SessionRecords } from "@/components/workouts/session-records";
import { METRIC_COLORS } from "@/lib/metric-colors";
import { compareWithHistory, computeSplits, sessionFacts, type Fact, type Split } from "@/lib/workout-analysis";
import {
  SAMPLE,
  avgSpeedKmh,
  fmtDistance,
  fmtDuration,
  fmtPace,
  paceSec,
  paceUnit,
  sportLabel,
  usesPace,
  type Workout,
  type WorkoutDetail,
} from "@/lib/workouts";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };
const ZONE_COLORS = ["#FDA4AF", "#FB7185", "#F43F5E", "#E11D48", "#9F1239"];

export function ActivityDetail({ id }: { id: string }) {
  const t = useTranslations("activities");
  const format = useFormatter();
  const { workouts, isDemo, sleep } = useDashboard();
  const workout = workouts.find((w) => w.id === id);
  const detail = useWorkoutDetail(workout?.detailId ?? null, isDemo);

  if (!workout) {
    // Workouts arrive with the rest of the Polar data: until that first
    // fetch lands, an unknown id may simply not be loaded yet.
    const stillLoading = !isDemo && sleep === null;
    return (
      <div>
        <BackLink />
        {stillLoading ? (
          <div className="py-16 flex justify-center" role="status">
            <SportLoader size={56} />
          </div>
        ) : (
          <div className="rounded-3xl p-8 max-w-[640px]" style={card}>
            <h1 className="font-display text-[26px] mb-2" style={{ color: "var(--text)" }}>{t("detail.notFoundTitle")}</h1>
            <p className="text-[15px]" style={{ color: "var(--text-dim)" }}>{t("detail.notFoundBody")}</p>
          </div>
        )}
      </div>
    );
  }

  const label = sportLabel(workout);
  const when = new Date(workout.startTime);

  return (
    <div className="space-y-5">
      <BackLink />
      <div className="flex items-center gap-4">
        <SportIcon family={workout.family} size={56} />
        <div className="min-w-0">
          <p className="eyebrow mb-1" style={{ color: "var(--text-muted)" }}>
            {format.dateTime(when, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} ·{" "}
            {format.dateTime(when, { hour: "2-digit", minute: "2-digit" })}
            {workout.device ? ` · ${workout.device}` : ""}
          </p>
          <h1 className="font-display text-[32px] sm:text-[42px]" style={{ color: "var(--text)" }}>{label}</h1>
        </div>
        <Link
          href={`/dashboard/activities/${encodeURIComponent(workout.id)}/compare`}
          className="press ml-auto inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full text-[14px] font-semibold no-underline shrink-0"
          style={{ border: "1px solid var(--border)", color: "var(--text)" }}
        >
          <GitCompare size={16} aria-hidden="true" />
          {t("detail.compare")}
        </Link>
      </div>

      <KeyStats w={workout} />

      <Analysis workout={workout} detail={detail.status === "ready" ? detail.detail : null} detailLoading={detail.status === "loading"} />

      <SessionRecords workout={workout} />

      {detail.status === "loading" && (
        <div className="py-10 flex justify-center" role="status">
          <SportLoader size={48} />
          <span className="sr-only">{t("detail.loading")}</span>
        </div>
      )}
      {(detail.status === "unavailable" || detail.status === "error") && (
        <p className="rounded-2xl p-5 text-[14px] leading-relaxed" style={{ ...card, color: "var(--text-dim)" }}>
          {detail.status === "unavailable" ? t("detail.unavailable") : t("detail.error")}
        </p>
      )}
      {detail.status === "ready" && <DetailCharts d={detail.detail} />}
    </div>
  );
}

function BackLink() {
  const t = useTranslations("activities");
  return (
    <Link href="/dashboard/activities" className="inline-flex items-center gap-1.5 min-h-[36px] text-[14px] font-semibold no-underline" style={{ color: "var(--text-dim)" }}>
      <ArrowLeft size={16} aria-hidden="true" />
      {t("detail.back")}
    </Link>
  );
}

function KeyStats({ w }: { w: Workout }) {
  const t = useTranslations("activities.stats");
  const pace = paceSec(w);
  const speed = avgSpeedKmh(w);
  const stats: { label: string; value: string; unit?: string }[] = [];
  if (w.distanceM) {
    const [v, u] = fmtDistance(w.distanceM, w.family).split(" ");
    stats.push({ label: t("distance"), value: v, unit: u });
  }
  stats.push({ label: t("duration"), value: fmtDuration(w.durationSec) });
  if (usesPace(w.family) && pace) stats.push({ label: t("pace"), value: fmtPace(pace), unit: paceUnit(w.family) });
  else if (speed) stats.push({ label: t("speed"), value: speed.toFixed(1), unit: "km/h" });
  if (w.hrAvg) stats.push({ label: t("hrAvg"), value: String(w.hrAvg), unit: "bpm" });
  if (w.hrMax) stats.push({ label: t("hrMax"), value: String(w.hrMax), unit: "bpm" });
  if (w.calories) stats.push({ label: t("calories"), value: w.calories.toLocaleString(), unit: "kcal" });
  if (w.trainingLoad) stats.push({ label: t("load"), value: String(Math.round(w.trainingLoad)) });
  if (w.runningIndex) stats.push({ label: t("runningIndex"), value: String(w.runningIndex) });

  return (
    <dl className="grid gap-3 grid-cols-2 sm:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="rounded-2xl p-4" style={card}>
          <dt className="eyebrow" style={{ color: "var(--text-dim)" }}>{s.label}</dt>
          <dd className="m-0 mt-1.5 font-numeric text-[26px]" style={{ color: "var(--text)" }}>
            {s.value}
            {s.unit && (
              <span className="ml-1 text-[13px] font-medium not-italic" style={{ color: "var(--text-dim)", fontStretch: "100%" }}>{s.unit}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** "How you did": the comparison with your own history, worded by the AI route. */
function Analysis({ workout, detail, detailLoading }: { workout: Workout; detail: WorkoutDetail | null; detailLoading: boolean }) {
  const t = useTranslations("activities.analysis");
  const locale = useLocale();
  const { workouts } = useDashboard();
  const factText = useFactText();
  const label = sportLabel(workout);

  const history = useMemo(() => compareWithHistory(workout, workouts), [workout, workouts]);
  const splits = useMemo(() => (detail ? computeSplits(detail) : []), [detail]);
  const facts: Fact[] = useMemo(() => [...history.facts, ...(detail ? sessionFacts(detail, splits) : [])], [history, detail, splits]);

  // Wait for the samples (if they're coming) so the AI sees every fact once.
  const insight = useActivityInsight(label, detailLoading ? [] : facts, history.peerCount, locale);

  return (
    <section aria-labelledby="analysis-title" className="hero-card rounded-3xl p-6 sm:p-7">
      <div className="relative">
        <h2 id="analysis-title" className="eyebrow flex items-center gap-2" style={{ color: "#c6f432" }}>
          <Sparkles size={14} aria-hidden="true" />
          {t("title")}
        </h2>
        <div aria-live="polite" className="mt-3">
          {facts.length === 0 ? (
            <p className="text-[16px] leading-relaxed" style={{ color: "rgba(255,255,255,0.84)" }}>
              {t("notEnough", { sport: label.toLowerCase() })}
            </p>
          ) : insight.status === "ai" ? (
            <p className="text-[17px] sm:text-[18px] leading-relaxed max-w-[62ch]" style={{ color: "#ffffff" }}>{insight.text}</p>
          ) : insight.status === "loading" || insight.status === "idle" || detailLoading ? (
            <p className="text-[15px]" style={{ color: "rgba(255,255,255,0.76)" }}>{t("thinking")}</p>
          ) : (
            <p className="text-[16px] leading-relaxed" style={{ color: "rgba(255,255,255,0.84)" }}>
              {t("fallbackLead", { sport: label.toLowerCase() })}
            </p>
          )}
        </div>

        {facts.length > 0 && (
          <ul className="mt-5 flex flex-wrap gap-2 list-none p-0 m-0">
            {facts.map((f) => (
              <li
                key={f.key}
                className="text-[13px] font-semibold px-3 py-1.5 rounded-full"
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  color: f.tone === "good" ? "#c6f432" : f.tone === "bad" ? "#ff8fa3" : "rgba(255,255,255,0.9)",
                }}
              >
                {factText(f, label)}
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-[12px]" style={{ color: "rgba(255,255,255,0.7)" }}>
          {history.peerCount >= 3 ? t("basis", { count: history.peerCount, sport: label.toLowerCase() }) : t("basisSession")}
          {insight.status === "ai" && ` ${t("aiNote")}`}
        </p>
      </div>
    </section>
  );
}

function DetailCharts({ d }: { d: WorkoutDetail }) {
  const t = useTranslations("activities.detail");
  const splits = useMemo(() => computeSplits(d), [d]);
  const hr = d.samples.find((s) => s.type === SAMPLE.HR);
  const speed = d.samples.find((s) => s.type === SAMPLE.SPEED);
  const alt = d.samples.find((s) => s.type === SAMPLE.ALTITUDE);
  const pace = usesPace(d.family);

  // Charts don't need every 1-5 s sample: ~240 points keeps them light.
  const down = (data: (number | null)[], rate: number) => {
    const step = Math.max(1, Math.ceil(data.length / 240));
    const labels: string[] = [];
    const values: (number | null)[] = [];
    for (let i = 0; i < data.length; i += step) {
      const chunk = data.slice(i, i + step).filter((v): v is number => v != null && v > 0);
      values.push(chunk.length ? chunk.reduce((a, b) => a + b, 0) / chunk.length : null);
      const sec = i * rate;
      labels.push(`${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`);
    }
    return { labels, values };
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        {hr && (
          <ChartCard title={t("hrChart")} sub={t("hrChartSub")}>
            {(() => {
              const s = down(hr.data, hr.rate);
              return (
                <LineChart
                  labels={s.labels}
                  datasets={[{ label: "bpm", data: s.values.map((v) => (v ? Math.round(v) : null)), borderColor: METRIC_COLORS.heartRate, backgroundColor: `${METRIC_COLORS.heartRate}22`, fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2 }]}
                  height={220}
                  ariaLabel={t("hrChartAria", { avg: d.hrAvg ?? "—", max: d.hrMax ?? "—" })}
                />
              );
            })()}
          </ChartCard>
        )}
        {speed && (d.family === "run" || d.family === "walk" || d.family === "ride") && (
          <ChartCard title={pace ? t("paceChart") : t("speedChart")} sub={pace ? t("paceChartSub") : t("speedChartSub")}>
            {(() => {
              const s = down(speed.data, speed.rate);
              // Pace in minutes per km, capped so standing still doesn't spike the axis.
              const values = pace ? s.values.map((v) => (v && v > 2 ? Math.round((60 / v) * 100) / 100 : null)) : s.values.map((v) => (v ? Math.round(v * 10) / 10 : null));
              return (
                <LineChart
                  labels={s.labels}
                  datasets={[{ label: pace ? "min/km" : "km/h", data: values, borderColor: METRIC_COLORS.activity, tension: 0.3, pointRadius: 0, borderWidth: 2 }]}
                  height={220}
                  ariaLabel={pace ? t("paceChartAria") : t("speedChartAria")}
                />
              );
            })()}
          </ChartCard>
        )}
      </div>

      <div className="grid gap-5 grid-cols-1 lg:grid-cols-2">
        {d.zones.some((z) => z.seconds > 0) && <ZonesCard d={d} />}
        {d.route.length > 1 ? <RouteMap d={d} /> : d.privacyTrimM ? <RouteHidden /> : null}
      </div>

      {splits.length > 1 && <SplitsCard splits={splits} family={d.family} />}

      {alt && (
        <ChartCard title={t("elevation")} sub={t("elevationSub")}>
          {(() => {
            const s = down(alt.data, alt.rate);
            return (
              <LineChart
                labels={s.labels}
                datasets={[{ label: "m", data: s.values.map((v) => (v != null ? Math.round(v) : null)), borderColor: "#94A3B8", backgroundColor: "#94A3B822", fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2 }]}
                height={160}
                ariaLabel={t("elevationAria")}
              />
            );
          })()}
        </ChartCard>
      )}
    </div>
  );
}

function ChartCard({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{title}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{sub}</p>
      {children}
    </section>
  );
}

function ZonesCard({ d }: { d: WorkoutDetail }) {
  const t = useTranslations("activities.detail");
  const total = d.zones.reduce((a, z) => a + z.seconds, 0) || 1;
  return (
    <ChartCard title={t("zones")} sub={t("zonesSub")}>
      <ul className="grid gap-2.5 list-none p-0 m-0">
        {[...d.zones].sort((a, b) => b.index - a.index).map((z) => {
          const pct = Math.round((z.seconds / total) * 100);
          return (
            <li key={z.index} className="grid grid-cols-[64px_1fr_92px] items-center gap-3 text-[13px]">
              <span className="font-semibold" style={{ color: "var(--text)" }}>
                {t("zone", { n: z.index })}
              </span>
              <span className="h-3 rounded-full overflow-hidden" style={{ background: "var(--surface-light)" }} aria-hidden="true">
                <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: ZONE_COLORS[z.index - 1] ?? ZONE_COLORS[2] }} />
              </span>
              <span className="text-right" style={{ color: "var(--text-dim)" }}>
                <span className="font-numeric" style={{ color: "var(--text)" }}>{fmtDuration(z.seconds)}</span> · {pct}%
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[12px]" style={{ color: "var(--text-muted)" }}>
        {t("zonesRanges", { list: [...d.zones].sort((a, b) => a.index - b.index).map((z) => `${z.index}: ${z.lower}–${z.upper}`).join(" · ") })}
      </p>
    </ChartCard>
  );
}

function SplitsCard({ splits, family }: { splits: Split[]; family: Workout["family"] }) {
  const t = useTranslations("activities.detail");
  const ride = family === "ride";
  // Seconds per km for every split, partial ones included, so bars compare like with like.
  const perKm = (s: Split) => s.seconds / (s.metres / 1000);
  const whole = splits.filter((s) => s.metres >= (ride ? 5000 : 1000));
  const fastest = whole.length ? whole.reduce((a, s) => (perKm(s) < perKm(a) ? s : a)) : null;
  const best = fastest ? perKm(fastest) : 1;

  return (
    <section className="rounded-3xl p-5 sm:p-6" style={card}>
      <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("splits")}</h2>
      <p className="text-[13px] mt-0.5 mb-4" style={{ color: "var(--text-muted)" }}>{ride ? t("splitsSubRide") : t("splitsSub")}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-[14px] border-collapse">
          <thead>
            <tr className="text-left" style={{ color: "var(--text-muted)" }}>
              <th scope="col" className="eyebrow font-bold py-2 pr-3">{ride ? "5 km" : "km"}</th>
              <th scope="col" className="eyebrow font-bold py-2 pr-3">{ride ? t("speedCol") : t("paceCol")}</th>
              <th scope="col" className="hidden sm:table-cell eyebrow font-bold py-2 pr-3 w-[40%]"><span className="sr-only">{t("barCol")}</span></th>
              <th scope="col" className="eyebrow font-bold py-2 text-right">{t("hrCol")}</th>
            </tr>
          </thead>
          <tbody>
            {splits.map((s) => {
              const isFastest = fastest?.index === s.index;
              const value = ride ? `${(3600 / perKm(s)).toFixed(1)} km/h` : `${fmtPace(perKm(s))} /km`;
              return (
                <tr key={s.index} style={{ borderTop: "1px solid var(--border)" }}>
                  <th scope="row" className="py-2 pr-3 text-left font-semibold" style={{ color: "var(--text)" }}>
                    {s.metres < (ride ? 5000 : 1000) ? (s.metres / 1000).toFixed(2) : s.index * (ride ? 5 : 1)}
                  </th>
                  <td className="py-2 pr-3 font-numeric" style={{ color: "var(--text)" }}>
                    {value}
                    {isFastest && <span className="ml-2 text-[11px] font-bold not-italic" style={{ color: "var(--good-text)", fontStretch: "100%" }}>{t("fastest")}</span>}
                  </td>
                  <td className="hidden sm:table-cell py-2 pr-3" aria-hidden="true">
                    <span className="block h-2 rounded-full" style={{ width: `${Math.min(100, Math.max(8, (best / perKm(s)) * 100))}%`, background: isFastest ? "var(--accent)" : METRIC_COLORS.activity, opacity: isFastest ? 1 : 0.7 }} />
                  </td>
                  <td className="py-2 text-right" style={{ color: "var(--text-dim)" }}>{s.hrAvg ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** A route too short to show once both privacy zones are removed. */
function RouteHidden() {
  const t = useTranslations("activities.detail");
  return (
    <ChartCard title={t("route")} sub={t("routeHiddenSub")}>
      <p className="text-[14px] leading-relaxed" style={{ color: "var(--text-dim)" }}>{t("routeHidden")}</p>
    </ChartCard>
  );
}
