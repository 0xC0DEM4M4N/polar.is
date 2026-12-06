import { getKV } from "@/lib/kv";

function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  header.split(";").forEach((c) => {
    const [k, v] = c.trim().split("=");
    if (k) cookies[k] = v ? decodeURIComponent(v) : "";
  });
  return cookies;
}

async function getUserId(request: Request): Promise<string | null> {
  const kv = getKV();
  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = cookies.polar_session;
  if (!sessionId) return null;

  const sessionJson = await kv.get(sessionId);
  if (!sessionJson) return null;

  const session = JSON.parse(sessionJson) as { user?: string };
  return session.user || null;
}

interface WeightEntry {
  date: string;
  weightKg: number;
  note?: string;
  createdAt: string;
}

export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const url = new URL(request.url);
  const range = Math.min(365, Math.max(1, Number(url.searchParams.get("range")) || 90));
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - range);
  const cutoffDate = cutoff.toISOString().split("T")[0];

  const kv = getKV();
  const list = await kv.list({ prefix: `weight:${userId}:` });
  const entries = list.keys
    .map((k) => k.metadata as WeightEntry | undefined)
    .filter((e): e is WeightEntry => !!e && e.date >= cutoffDate)
    .sort((a, b) => a.date.localeCompare(b.date));

  return Response.json({ entries });
}

export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { weightKg?: number; date?: string; note?: string };
    const weightKg = Number(body.weightKg);
    if (!weightKg || weightKg <= 0 || weightKg > 500) {
      return Response.json({ error: "Invalid weight" }, { status: 400 });
    }
    const date = body.date || new Date().toISOString().split("T")[0];

    const entry: WeightEntry = {
      date,
      weightKg,
      note: body.note?.trim().slice(0, 200) || undefined,
      createdAt: new Date().toISOString(),
    };

    const kv = getKV();
    await kv.put(`weight:${userId}:${date}`, JSON.stringify(entry), { metadata: entry });
    return Response.json(entry);
  } catch {
    return Response.json({ error: "Invalid weight data" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const userId = await getUserId(request);
  if (!userId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  if (!date) {
    return Response.json({ error: "Missing date" }, { status: 400 });
  }

  const kv = getKV();
  await kv.delete(`weight:${userId}:${date}`);
  return Response.json({ ok: true });
}
