import { getKV } from "@/lib/kv";
import { getSessionUserId } from "@/lib/session-user";
import { isMindfulType, mergeSessions, type MindfulSession } from "@/lib/mindful";
import type { IngestLink } from "@/lib/ingest-key";

// Your relaxation and breathing sessions: logged here by hand or sent by
// the HC Webhook app (see ./ingest). Removed by "Delete my data".
async function load(userId: string): Promise<MindfulSession[]> {
  const json = await getKV().get(`mindful:${userId}`);
  return json ? (JSON.parse(json) as MindfulSession[]) : [];
}

export async function GET(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const [sessions, linkJson] = await Promise.all([load(userId), getKV().get(`ingest-of:${userId}`)]);
  const link = linkJson ? (JSON.parse(linkJson) as IngestLink) : null;
  return Response.json({ sessions, connection: link ? { created: link.created, lastSync: link.lastSync, lastCount: link.lastCount } : null });
}

export async function POST(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  let body: { type?: unknown; minutes?: unknown; start?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const minutes = Number(body.minutes);
  const start = typeof body.start === "string" ? body.start : "";
  if (!isMindfulType(body.type) || !Number.isFinite(minutes) || minutes <= 0 || minutes > 360 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(start)) {
    return Response.json({ error: "Invalid session" }, { status: 400 });
  }
  const session: MindfulSession = { id: `m:${crypto.randomUUID()}`, type: body.type, start: start.slice(0, 16) + ":00", sec: Math.round(minutes * 60), source: "manual" };
  const sessions = mergeSessions(await load(userId), [session]);
  await getKV().put(`mindful:${userId}`, JSON.stringify(sessions));
  return Response.json({ session });
}

export async function DELETE(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return Response.json({ error: "Missing id" }, { status: 400 });
  const sessions = (await load(userId)).filter((s) => s.id !== id);
  await getKV().put(`mindful:${userId}`, JSON.stringify(sessions));
  return Response.json({ deleted: true });
}
