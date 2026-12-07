import type { NightHistory } from "@/lib/night-history";
import type { MindfulSession } from "@/lib/mindful";
import { sessionDay } from "@/lib/mindful";
import { goalProgress, type WeeklyGoal } from "@/lib/goals";
import { shiftDay } from "@/lib/hrv-drivers";
import { fmtDuration, sportLabel, type Workout } from "@/lib/workouts";

export interface EmailContent {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null;
};
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * The Sunday email: the week Monday to Sunday against the week before.
 * English only for now; numbers only from your own data, nothing invented.
 */
export function weeklyEmail(opts: {
  to: string;
  siteUrl: string;
  workouts: Workout[];
  nights: NightHistory;
  mindful: MindfulSession[];
  goal: WeeklyGoal | null;
  today: string; // the Sunday, YYYY-MM-DD
}): EmailContent {
  const { workouts, nights, mindful, goal, today, siteUrl } = opts;
  const dow = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7;
  const mon = shiftDay(today, -dow);
  const prevMon = shiftDay(mon, -7);
  const inRange = (d: string, a: string, b: string) => d >= a && d <= b;
  const week = workouts.filter((w) => inRange(w.startTime.slice(0, 10), mon, shiftDay(mon, 6)));
  const prev = workouts.filter((w) => inRange(w.startTime.slice(0, 10), prevMon, shiftDay(prevMon, 6)));
  const sum = (ws: Workout[]) => ({
    n: ws.length,
    km: ws.reduce((a, w) => a + (w.distanceM ?? 0), 0) / 1000,
    h: ws.reduce((a, w) => a + w.durationSec, 0) / 3600,
    load: ws.reduce((a, w) => a + (w.trainingLoad ?? 0), 0),
  });
  const s = sum(week);
  const p = sum(prev);
  const delta = (a: number, b: number, unit = "") => (b ? `${a >= b ? "+" : "−"}${Math.abs(a - b).toFixed(unit === "km" || unit === "h" ? 1 : 0)}${unit ? " " + unit : ""} vs last week` : "");

  const nightVals = (a: string, b: string, k: "hrv" | "rhr" | "sleepH") =>
    Object.entries(nights).filter(([d]) => inRange(d, a, b)).map(([, n]) => n[k]).filter((x): x is number => typeof x === "number" && x > 0);
  const hrvWeek = mean(nightVals(shiftDay(mon, 1), shiftDay(today, 1), "hrv"));
  const hrvPrev = mean(nightVals(shiftDay(prevMon, 1), mon, "hrv"));
  const hrvNormal = median(nightVals(shiftDay(today, -35), shiftDay(today, -7), "hrv"));
  const sleepWeek = mean(nightVals(shiftDay(mon, 1), shiftDay(today, 1), "sleepH"));
  const rhrWeek = mean(nightVals(shiftDay(mon, 1), shiftDay(today, 1), "rhr"));
  const relaxMin = Math.round(mindful.filter((m) => inRange(sessionDay(m), mon, today)).reduce((a, m) => a + m.sec / 60, 0));
  const longest = [...week].sort((a, b) => b.durationSec - a.durationSec)[0];
  const gp = goal ? goalProgress(goal, workouts, new Date(today + "T12:00:00Z")) : null;

  const rows: [string, string, string][] = [
    ["Sessions", String(s.n), delta(s.n, p.n)],
    ["Distance", `${s.km.toFixed(1)} km`, delta(s.km, p.km, "km")],
    ["Time", `${s.h.toFixed(1)} h`, delta(s.h, p.h, "h")],
    ["Training load", String(Math.round(s.load)), delta(s.load, p.load)],
  ];
  const wellbeing: [string, string, string][] = [];
  if (hrvWeek) wellbeing.push(["HRV", `${Math.round(hrvWeek)} ms`, hrvNormal ? `${hrvWeek >= hrvNormal ? "+" : "−"}${Math.abs(Math.round(((hrvWeek - hrvNormal) / hrvNormal) * 100))}% vs your normal` : hrvPrev ? delta(hrvWeek, hrvPrev, "ms") : ""]);
  if (sleepWeek) wellbeing.push(["Sleep", `${sleepWeek.toFixed(1)} h a night`, ""]);
  if (rhrWeek) wellbeing.push(["Resting HR", `${Math.round(rhrWeek)} bpm`, ""]);
  wellbeing.push(["Relaxation", `${relaxMin} min`, ""]);

  const headline =
    s.n === 0
      ? "A rest week."
      : `${s.n} session${s.n === 1 ? "" : "s"}, ${s.km.toFixed(1)} km and ${fmtDuration(Math.round(s.h * 3600))} of training.`;
  const extra: string[] = [];
  if (longest) extra.push(`Longest: ${sportLabel(longest)}, ${longest.distanceM ? (longest.distanceM / 1000).toFixed(1) + " km, " : ""}${fmtDuration(longest.durationSec)}.`);
  if (gp && goal) extra.push(gp.current >= goal.target ? `Weekly goal reached${gp.streak > 1 ? `: ${gp.streak} weeks in a row` : ""}.` : `Weekly goal: ${Math.round(gp.current * 10) / 10} of ${goal.target}.`);

  const subject = `Your week in sport: ${headline.replace(/\.$/, "")}`;
  const text = [
    headline,
    ...extra,
    "",
    ...rows.map(([k, v, d]) => `${k}: ${v}${d ? ` (${d})` : ""}`),
    "",
    ...wellbeing.map(([k, v, d]) => `${k}: ${v}${d ? ` (${d})` : ""}`),
    "",
    `Open polar.is: ${siteUrl}/en-gb/dashboard`,
    `Stop these emails: ${siteUrl}/en-gb/dashboard/settings#weekly-email`,
  ].join("\n");

  const tr = (r: [string, string, string]) =>
    `<tr><td style="padding:8px 0;color:#5a6773">${esc(r[0])}</td><td style="padding:8px 0;font-weight:700;color:#16202a;text-align:right">${esc(r[1])}</td><td style="padding:8px 0 8px 12px;color:#5a6773;font-size:13px;text-align:right">${esc(r[2])}</td></tr>`;
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f4f4f7;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f7;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#141c22;padding:24px 28px"><div style="color:#c6f432;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase">Your week in sport</div>
<div style="color:#ffffff;font-size:22px;font-weight:800;margin-top:6px;line-height:1.3">${esc(headline)}</div>
${extra.map((e) => `<div style="color:rgba(255,255,255,.8);font-size:14px;margin-top:6px">${esc(e)}</div>`).join("")}</td></tr>
<tr><td style="padding:20px 28px 4px"><div style="font-size:15px;font-weight:800;color:#16202a">Training</div>
<table role="presentation" width="100%" style="border-collapse:collapse;font-size:15px">${rows.map(tr).join("")}</table></td></tr>
<tr><td style="padding:12px 28px 4px"><div style="font-size:15px;font-weight:800;color:#16202a">Recovery</div>
<table role="presentation" width="100%" style="border-collapse:collapse;font-size:15px">${wellbeing.map(tr).join("")}</table></td></tr>
<tr><td style="padding:20px 28px 28px"><a href="${esc(siteUrl)}/en-gb/dashboard" style="display:inline-block;background:#c6f432;color:#16202a;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:999px">Open polar.is</a></td></tr>
</table>
<p style="font-size:12px;color:#5a6773;margin:16px 0 0">Sent by your own polar.is. <a href="${esc(siteUrl)}/en-gb/dashboard/settings#weekly-email" style="color:#3f5a00">Stop these emails</a></p>
</td></tr></table></body></html>`;
  return { to: opts.to, subject, text, html };
}
