import { getKV } from "@/lib/kv";

// The weekly email: your address and on/off. The Polar access token is kept
// alongside so the Sunday job can fetch fresh data without you visiting.
export interface EmailSub {
  email: string;
  enabled: boolean;
  token: string;
}

function cookie(request: Request, name: string) {
  const m = new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get("cookie") || "");
  return m ? decodeURIComponent(m[1]) : null;
}

async function session(request: Request) {
  const id = cookie(request, "polar_session");
  if (!id) return null;
  const json = await getKV().get(id);
  if (!json) return null;
  const s = JSON.parse(json) as { user?: string; token?: string };
  return s.user && s.token ? { user: s.user, token: s.token } : null;
}

export async function GET(request: Request) {
  const s = await session(request);
  if (!s) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const json = await getKV().get(`email-sub:${s.user}`);
  const sub = json ? (JSON.parse(json) as EmailSub) : null;
  return Response.json({ email: sub?.email ?? "", enabled: sub?.enabled ?? false });
}

export async function POST(request: Request) {
  const s = await session(request);
  if (!s) return Response.json({ error: "Not authenticated" }, { status: 401 });
  let body: { email?: unknown; enabled?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().slice(0, 200) : "";
  const enabled = body.enabled === true;
  if (enabled && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Invalid email" }, { status: 400 });
  if (!enabled && !email) {
    await getKV().delete(`email-sub:${s.user}`);
    return Response.json({ email: "", enabled: false });
  }
  const sub: EmailSub = { email, enabled, token: s.token };
  await getKV().put(`email-sub:${s.user}`, JSON.stringify(sub));
  return Response.json({ email, enabled });
}
