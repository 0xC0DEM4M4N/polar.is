import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getKV } from "@/lib/kv";
import { factToEnglish, type InsightRequest } from "@/lib/insight-text";

const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const LANGUAGES: Record<string, string> = { "en-gb": "British English", "en-us": "American English", "fr-fr": "French" };

function buildPrompt(req: InsightRequest): string {
  const lines = req.facts.map((f) => `- ${factToEnglish(f, req.sport)}`);
  return `You are a supportive, plain-spoken endurance coach writing a short read on one training session for a fitness dashboard. The athlete's session was a ${req.sport.toLowerCase()}. It was compared with their previous ${req.peerCount} sessions of the same sport.

Use ONLY the facts below. Never invent, estimate or round any number that isn't given. Write 2-4 short sentences in ${LANGUAGES[req.locale] ?? "British English"}, second person ("you ran..."). Lead with the most meaningful takeaway about their fitness or effort, then one practical, low-key suggestion for next time. No medical advice, no bullet points, no headings, no exclamation marks.

Facts:
${lines.join("\n")}`;
}

async function cacheKey(req: InsightRequest): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(req));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return "insight:" + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

export async function POST(request: Request) {
  let body: InsightRequest;
  try {
    body = (await request.json()) as InsightRequest;
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (!Array.isArray(body.facts) || body.facts.length === 0 || body.facts.length > 20 || typeof body.sport !== "string" || body.sport.length > 60) {
    return Response.json({ source: "fallback", reason: "not-enough-data" });
  }

  // Same session, same facts, same words: no need to ask the model twice.
  // The key is a hash of the facts only, with nothing identifying the user.
  const kv = getKV();
  const key = await cacheKey(body);
  const cached = await kv.get(key);
  if (cached) return Response.json({ text: cached, source: "ai" });

  const ai = getCloudflareContext().env.AI;
  if (!ai) return Response.json({ source: "fallback", reason: "no-binding" });

  try {
    const result = await ai.run(MODEL, {
      messages: [{ role: "user", content: buildPrompt(body) }],
      max_tokens: 220,
    });
    const text = typeof result === "object" && result && "response" in result ? String(result.response).trim() : "";
    if (!text) throw new Error("Empty response from model");
    await kv.put(key, text, { expirationTtl: 60 * 60 * 24 * 30 });
    return Response.json({ text, source: "ai" });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number })?.status;
    const isRateLimited = status === 429 || /rate.?limit|quota|budget|too many requests/i.test(message);
    console.error("Workers AI activity insight failed:", message);
    return Response.json({ source: "fallback", reason: isRateLimited ? "rate-limited" : "error" });
  }
}
