import { getKV } from "@/lib/kv";
import { getSessionUserId } from "@/lib/session-user";

// The nightly HRV/sleep history the proxy saves as Polar data arrives.
export async function GET(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const json = await getKV().get(`nights:${userId}`);
  return Response.json({ nights: json ? JSON.parse(json) : {} });
}
