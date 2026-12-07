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

function cookieStr(
  name: string,
  value: string,
  opts: {
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: string;
    maxAge?: number;
    path?: string;
  } = {}
): string {
  let str = `${name}=${encodeURIComponent(value)}`;
  if (opts.httpOnly) str += "; HttpOnly";
  if (opts.secure) str += "; Secure";
  if (opts.sameSite) str += `; SameSite=${opts.sameSite}`;
  if (opts.maxAge) str += `; Max-Age=${Math.round(opts.maxAge / 1000)}`;
  if (opts.path) str += `; Path=${opts.path}`;
  return str;
}

function isLocalhost(urlStr: string): boolean {
  const url = new URL(urlStr);
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

// KV lists at most 1,000 keys per call, so follow the cursor until done.
async function deleteByPrefix(kv: ReturnType<typeof getKV>, prefix: string) {
  let cursor: string | undefined;
  do {
    const page = (await kv.list({ prefix, cursor })) as { keys: { name: string }[]; list_complete: boolean; cursor?: string };
    await Promise.all(page.keys.map((k) => kv.delete(k.name)));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

export async function POST(request: Request) {
  const kv = getKV();

  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = cookies.polar_session;

  if (sessionId) {
    const sessionJson = await kv.get(sessionId);
    if (sessionJson) {
      const session = JSON.parse(sessionJson) as { user?: string };
      if (session.user) {
        await kv.delete(`consent:${session.user}`);
        await kv.delete(`exercises-cache:${session.user}`);
        await kv.delete(`profile:${session.user}`);
        await kv.delete(`goals:${session.user}`);
        await kv.delete(`mindful:${session.user}`);
        await kv.delete(`avatar-photo:${session.user}`);
        await kv.delete(`route-overview:${session.user}`);
        await kv.delete(`email-sub:${session.user}`);
        await kv.delete(`imported:${session.user}`);
        await kv.delete(`nights:${session.user}`);
        const link = await kv.get(`ingest-of:${session.user}`);
        if (link) await kv.delete(`ingest:${(JSON.parse(link) as { hash: string }).hash}`);
        await kv.delete(`ingest-of:${session.user}`);
        await deleteByPrefix(kv, `weight:${session.user}:`);
        await deleteByPrefix(kv, `exercise-detail:${session.user}:`);
      }
    }
    await kv.delete(sessionId);
  }

  return Response.json(
    { deleted: true },
    {
      headers: {
        "Set-Cookie": cookieStr("polar_session", "", {
          httpOnly: true,
          secure: !isLocalhost(request.url),
          sameSite: "Lax",
          maxAge: 0,
          path: "/",
        }),
      },
    }
  );
}
