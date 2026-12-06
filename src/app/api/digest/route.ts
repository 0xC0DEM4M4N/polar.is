import { getCloudflareContext } from "@opennextjs/cloudflare";
import { digestFallbackText, type WeeklyStats } from "@/lib/digest";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function buildPrompt(stats: WeeklyStats): string {
  const lines = stats.metrics.map((m) => {
    const dir = m.pctChange > 0 ? "higher" : m.pctChange < 0 ? "lower" : "unchanged";
    const days = m.notableDays.length ? `, driven mostly by ${m.notableDays.join(" and ")}` : "";
    const valueStr = m.unit ? `${m.thisWeekAvg.toFixed(1)}${m.unit}` : `${Math.round(m.thisWeekAvg)}`;
    return `- ${m.label}: averaged ${valueStr} this week, ${Math.abs(m.pctChange).toFixed(0)}% ${dir} than last week${days}.`;
  });

  return `You are writing a short weekly health summary for a fitness dashboard. Use ONLY the numbers given below — never invent, estimate, or round a number that isn't explicitly stated. Write 2-3 short, plain-English sentences, second person ("your HRV..."), no medical advice, no bullet points, no headings, just prose.

This week's stats:
${lines.join("\n")}`;
}

export async function POST(request: Request) {
  let stats: WeeklyStats;
  try {
    stats = (await request.json()) as WeeklyStats;
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!stats.hasEnoughData || !stats.metrics?.length) {
    return Response.json({ text: digestFallbackText(stats), source: "fallback", reason: "not-enough-data" });
  }

  const ai = getCloudflareContext().env.AI;
  if (!ai) {
    // Workers AI's binding only exists in an actual Workers runtime
    // (deployed, or `opennextjs-cloudflare preview`) — `next dev` has no
    // such binding, so this is the expected local-dev path, not an error
    // worth surfacing to the person looking at the dashboard.
    return Response.json({ text: digestFallbackText(stats), source: "fallback", reason: "no-binding" });
  }

  try {
    const result = await ai.run(MODEL, {
      messages: [{ role: "user", content: buildPrompt(stats) }],
      max_tokens: 200,
    });
    const text = typeof result === "object" && result && "response" in result ? String(result.response).trim() : "";
    if (!text) throw new Error("Empty response from model");
    return Response.json({ text, source: "ai" });
  } catch (err) {
    // Cloudflare's own client throws on rate limits/exhausted neuron
    // budget with a message/status that usually mentions it explicitly —
    // matched best-effort since Workers AI doesn't expose a stable error
    // code for this, so an unmatched failure still degrades safely to the
    // generic "error" reason rather than crashing the request.
    const message = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number; httpStatus?: number })?.status ?? (err as { httpStatus?: number })?.httpStatus;
    const isRateLimited = status === 429 || /rate.?limit|quota|budget|too many requests/i.test(message);
    console.error("Workers AI digest generation failed:", message);
    return Response.json({
      text: digestFallbackText(stats),
      source: "fallback",
      reason: isRateLimited ? "rate-limited" : "error",
    });
  }
}
