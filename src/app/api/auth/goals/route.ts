import { getKV } from "@/lib/kv";
import { isValidGoal } from "@/lib/goals";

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
  const sessionId = parseCookies(request.headers.get("cookie")).polar_session;
  if (!sessionId) return null;
  const sessionJson = await getKV().get(sessionId);
  if (!sessionJson) return null;
  return (JSON.parse(sessionJson) as { user?: string }).user || null;
}

// Your weekly goal. One small record per user, removed by "Delete my data".
export async function GET(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const json = await getKV().get(`goals:${userId}`);
  return Response.json({ goal: json ? JSON.parse(json) : null });
}

export async function POST(request: Request) {
  const userId = await getUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const goal = (body as { goal?: unknown }).goal;
  if (goal === null) {
    await getKV().delete(`goals:${userId}`);
    return Response.json({ goal: null });
  }
  if (!isValidGoal(goal)) return Response.json({ error: "Invalid goal" }, { status: 400 });
  await getKV().put(`goals:${userId}`, JSON.stringify({ type: goal.type, target: goal.target }));
  return Response.json({ goal: { type: goal.type, target: goal.target } });
}
