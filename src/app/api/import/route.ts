import { getKV } from "@/lib/kv";
import { getSessionUserId } from "@/lib/session-user";
import type { NightHistory } from "@/lib/night-history";
import type { ImportedSession } from "@/lib/polar-export";

// Sessions and nights from your Polar data export. The export is unpacked
// in your browser; only compact summaries arrive here.
const MAX_SESSIONS = 6000;

async function load(userId: string): Promise<ImportedSession[]> {
  const json = await getKV().get(`imported:${userId}`);
  return json ? (JSON.parse(json) as ImportedSession[]) : [];
}

export async function GET(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  return Response.json({ sessions: await load(userId) });
}

export async function POST(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  let body: { sessions?: unknown; nights?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const kv = getKV();
  let added = 0;
  if (Array.isArray(body.sessions)) {
    const incoming = (body.sessions as ImportedSession[]).filter(
      (x) => x && x.w && typeof x.w.startTime === "string" && typeof x.w.durationSec === "number" && String(x.w.id).startsWith("imp:")
    );
    const byStart = new Map((await load(userId)).map((x) => [x.w.startTime, x]));
    for (const x of incoming) {
      if (!byStart.has(x.w.startTime)) added++;
      byStart.set(x.w.startTime, x);
    }
    const all = [...byStart.values()].sort((a, b) => (a.w.startTime < b.w.startTime ? 1 : -1)).slice(0, MAX_SESSIONS);
    await kv.put(`imported:${userId}`, JSON.stringify(all));
  }
  let nights = 0;
  if (body.nights && typeof body.nights === "object") {
    const incoming = body.nights as NightHistory;
    const json = await kv.get(`nights:${userId}`);
    const h: NightHistory = json ? JSON.parse(json) : {};
    for (const [d, n] of Object.entries(incoming)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !n || typeof n !== "object") continue;
      // Live data from Polar wins over the export for the same night.
      h[d] = { ...n, ...h[d] };
      nights++;
    }
    await kv.put(`nights:${userId}`, JSON.stringify(h));
  }
  return Response.json({ added, nights });
}

export async function DELETE(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  await getKV().delete(`imported:${userId}`);
  return Response.json({ deleted: true });
}
