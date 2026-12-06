import { getKV } from "@/lib/kv";
import { hashKey, type IngestLink } from "@/lib/ingest-key";
import { fromHealthConnect, mergeSessions, type MindfulSession } from "@/lib/mindful";

/**
 * Receives syncs from the HC Webhook Android app, which reads Health Connect
 * (where Headspace and other apps save sessions) and posts JSON here. Set the
 * header `x-api-key: <your key>` in that app. Only mindfulness sessions are
 * kept; any other data types in the payload are ignored, not stored.
 */
export async function POST(request: Request) {
  const raw = request.headers.get("x-api-key") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  if (!raw.startsWith("pis_")) return Response.json({ error: "Missing or invalid key" }, { status: 401 });
  const kv = getKV();
  const hash = await hashKey(raw);
  const userId = await kv.get(`ingest:${hash}`);
  if (!userId) return Response.json({ error: "Missing or invalid key" }, { status: 401 });

  if (Number(request.headers.get("content-length") || 0) > 2_000_000) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const incoming = fromHealthConnect(payload);
  const existingJson = await kv.get(`mindful:${userId}`);
  const existing = existingJson ? (JSON.parse(existingJson) as MindfulSession[]) : [];
  const before = new Set(existing.map((s) => s.id));
  const merged = mergeSessions(existing, incoming);
  await kv.put(`mindful:${userId}`, JSON.stringify(merged));

  const added = incoming.filter((s) => !before.has(s.id)).length;
  const linkJson = await kv.get(`ingest-of:${userId}`);
  if (linkJson) {
    const link = JSON.parse(linkJson) as IngestLink;
    await kv.put(`ingest-of:${userId}`, JSON.stringify({ ...link, lastSync: new Date().toISOString(), lastCount: incoming.length }));
  }
  return Response.json({ received: incoming.length, added });
}
