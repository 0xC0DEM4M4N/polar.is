import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getKV } from "@/lib/kv";
import type { MonthFacts } from "@/lib/month-recap";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const LANGUAGES: Record<string, string> = { "en-gb": "British English", "en-us": "American English", "fr-fr": "French" };
const DIST: Record<number, string> = { 1000: "1 km", 5000: "5 km", 10000: "10 km", 21097: "half marathon", 40000: "40 km" };

// English lines built here from numbers only: nothing free-form from the
// browser goes into the prompt.
function lines(f: MonthFacts): string[] {
  const out = [`${f.sessions} sessions, ${f.distanceKm} km, ${f.hours} hours, training load ${f.load}.`];
  if (f.prev) out.push(`Previous month: ${f.prev.sessions} sessions, ${f.prev.distanceKm} km, ${f.prev.hours} hours.`);
  if (f.biggestWeek) out.push(`Biggest week started ${f.biggestWeek.start}: ${f.biggestWeek.distanceKm} km in ${f.biggestWeek.hours} hours.`);
  if (f.longest) out.push(`Longest session: ${f.longest.sport.slice(0, 40)}, ${f.longest.distanceKm != null ? `${f.longest.distanceKm} km, ` : ""}${f.longest.minutes} minutes.`);
  if (f.prs.length) out.push(`Personal records set: ${f.prs.map((p) => `${p.family} ${DIST[p.metres] ?? `${p.metres} m`}`).join(", ")}.`);
  if (f.streakDays >= 2) out.push(`Longest streak: ${f.streakDays} days in a row with a session.`);
  if (f.mix.length) out.push(`Mix: ${f.mix.map((m) => `${m.family} ${m.sessions} sessions, ${m.hours} h`).join(", ")}.`);
  return out;
}

function valid(f: MonthFacts) {
  return /^\d{4}-\d{2}$/.test(f.month) && Number.isFinite(f.sessions) && f.sessions > 0 && f.sessions < 500 && Array.isArray(f.prs) && f.prs.length < 50 && Array.isArray(f.mix) && f.mix.length < 10;
}

export async function POST(request: Request) {
  let body: { locale: string; facts: MonthFacts };
  try {
    body = (await request.json()) as { locale: string; facts: MonthFacts };
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!body?.facts || !valid(body.facts)) return Response.json({ source: "fallback", reason: "not-enough-data" });

  const prompt = `You are a warm, plain-spoken endurance coach writing a short monthly recap for an athlete's training dashboard, in the spirit of a "month in sport" story.

Use ONLY the facts below. Never invent, estimate or round any number that isn't given. Write 3-5 sentences in ${LANGUAGES[body.locale] ?? "British English"}, second person. Celebrate what went well, note one honest pattern (for example consistency or a dip compared with last month), and end with one light suggestion for next month. No medical advice, no bullet points, no headings, no exclamation marks.

Facts for ${body.facts.month}:
${lines(body.facts).map((l) => `- ${l}`).join("\n")}`;

  const kv = getKV();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(prompt));
  const key = "recap:" + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
  const cached = await kv.get(key);
  if (cached) return Response.json({ text: cached, source: "ai" });

  const ai = getCloudflareContext().env.AI;
  if (!ai) return Response.json({ source: "fallback", reason: "no-binding" });
  try {
    const result = await ai.run(MODEL, { messages: [{ role: "user", content: prompt }], max_tokens: 300 });
    const text = typeof result === "object" && result && "response" in result ? String(result.response).trim() : "";
    if (!text) throw new Error("Empty response from model");
    await kv.put(key, text, { expirationTtl: 60 * 60 * 24 * 30 });
    return Response.json({ text, source: "ai" });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Workers AI monthly recap failed:", message);
    return Response.json({ source: "fallback", reason: /rate.?limit|quota|budget|429/i.test(message) ? "rate-limited" : "error" });
  }
}
