import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getKV } from "@/lib/kv";
import { normalizeWorkouts } from "@/lib/workouts";
import { mergeRecharge, mergeSleep, type NightHistory } from "@/lib/night-history";
import { mindfulFromWorkouts, mergeSessions, type MindfulSession } from "@/lib/mindful";
import { weeklyEmail, type EmailContent } from "@/lib/weekly-email";
import type { WeeklyGoal } from "@/lib/goals";
import type { EmailSub } from "@/app/api/email/settings/route";

/**
 * Builds weekly emails; the Worker wrapper (worker.ts) does the sending,
 * since only it can use Cloudflare's email binding.
 *  - x-cron-token header (the Sunday job): every subscriber
 *  - a signed-in session ("Send me a test"): just you
 */
const POLAR = "https://www.polaraccesslink.com";

async function polar(token: string, path: string): Promise<unknown> {
  const r = await fetch(`${POLAR}${path}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  return r.ok ? r.json().catch(() => null) : null;
}

function todayIn(tz = "Europe/London") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function buildFor(user: string, sub: EmailSub, siteUrl: string): Promise<EmailContent> {
  const kv = getKV();
  const [exercises, sleep, recharge, nightsJson, mindfulJson, goalJson, cacheJson] = await Promise.all([
    polar(sub.token, "/v3/exercises"),
    polar(sub.token, "/v3/users/sleep"),
    polar(sub.token, "/v3/users/nightly-recharge"),
    kv.get(`nights:${user}`),
    kv.get(`mindful:${user}`),
    kv.get(`goals:${user}`),
    kv.get(`exercises-cache:${user}`),
  ]);
  let nights: NightHistory = nightsJson ? JSON.parse(nightsJson) : {};
  nights = mergeRecharge(mergeSleep(nights, sleep), recharge);
  await kv.put(`nights:${user}`, JSON.stringify(nights));
  const cached = cacheJson ? (JSON.parse(cacheJson) as { data?: unknown[] } | unknown[]) : [];
  const cachedList = Array.isArray(cached) ? cached : Array.isArray(cached.data) ? cached.data : [];
  const raw = [...(Array.isArray(exercises) ? exercises : []), ...cachedList] as Record<string, unknown>[];
  const seen = new Set<string>();
  const workouts = normalizeWorkouts(raw).filter((w) => (seen.has(w.startTime) ? false : (seen.add(w.startTime), true)));
  const mindful = mergeSessions(mindfulJson ? (JSON.parse(mindfulJson) as MindfulSession[]) : [], mindfulFromWorkouts(workouts));
  return weeklyEmail({ to: sub.email, siteUrl, workouts, nights, mindful, goal: goalJson ? (JSON.parse(goalJson) as WeeklyGoal) : null, today: todayIn() });
}

export async function POST(request: Request) {
  const kv = getKV();
  const env = getCloudflareContext().env as { REDIRECT_URI?: string };
  const siteUrl = env.REDIRECT_URI ? new URL(env.REDIRECT_URI).origin : new URL(request.url).origin;

  const cronToken = request.headers.get("x-cron-token");
  if (cronToken) {
    const expected = await kv.get("cron-token");
    if (!expected || expected !== cronToken) return Response.json({ error: "Forbidden" }, { status: 403 });
    await kv.delete("cron-token");
    const emails: EmailContent[] = [];
    let cursor: string | undefined;
    do {
      const page = (await kv.list({ prefix: "email-sub:", cursor })) as { keys: { name: string }[]; list_complete: boolean; cursor?: string };
      for (const k of page.keys) {
        const sub = JSON.parse((await kv.get(k.name)) || "null") as EmailSub | null;
        if (sub?.enabled) emails.push(await buildFor(k.name.slice("email-sub:".length), sub, siteUrl));
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return Response.json({ emails });
  }

  const m = /(?:^|;\s*)polar_session=([^;]+)/.exec(request.headers.get("cookie") || "");
  const sessionJson = m ? await kv.get(decodeURIComponent(m[1])) : null;
  const s = sessionJson ? (JSON.parse(sessionJson) as { user?: string }) : null;
  if (!s?.user) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const sub = JSON.parse((await kv.get(`email-sub:${s.user}`)) || "null") as EmailSub | null;
  if (!sub?.email) return Response.json({ error: "No email address saved" }, { status: 400 });
  return Response.json({ emails: [await buildFor(s.user, sub, siteUrl)] });
}
