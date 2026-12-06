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

/** The Polar user id behind this request's session cookie, or null. */
export async function getSessionUserId(request: Request): Promise<string | null> {
  const sessionId = parseCookies(request.headers.get("cookie")).polar_session;
  if (!sessionId) return null;
  const sessionJson = await getKV().get(sessionId);
  if (!sessionJson) return null;
  return (JSON.parse(sessionJson) as { user?: string }).user || null;
}
