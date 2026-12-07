import { getKV } from "@/lib/kv";
import { getSessionUserId } from "@/lib/session-user";

// Your profile photo: resized in the browser to 256 px before upload, kept
// private (only served to your own session) and removed by "Delete my data".
const MAX_BYTES = 200_000;

export async function GET(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return new Response(null, { status: 401 });
  const stored = await getKV().get(`avatar-photo:${userId}`);
  if (!stored) return new Response(null, { status: 404 });
  const [, type, b64] = /^data:(image\/(?:webp|jpeg|png));base64,(.+)$/.exec(stored) ?? [];
  if (!b64) return new Response(null, { status: 404 });
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=31536000, immutable" } });
}

export async function POST(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  let body: { dataUrl?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : "";
  if (!/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(dataUrl) || dataUrl.length > MAX_BYTES * 1.37) {
    return Response.json({ error: "Invalid image" }, { status: 400 });
  }
  const kv = getKV();
  await kv.put(`avatar-photo:${userId}`, dataUrl);
  const existing = JSON.parse((await kv.get(`profile:${userId}`)) || "{}") as Record<string, unknown>;
  const profile = { name: "Polar User", colorFrom: "#C6F432", colorTo: "#1D9E75", ...existing, avatar: "photo", photoVersion: Date.now(), userId, updatedAt: new Date().toISOString() };
  await kv.put(`profile:${userId}`, JSON.stringify(profile), { expirationTtl: 31536000 });
  return Response.json(profile);
}

export async function DELETE(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  await getKV().delete(`avatar-photo:${userId}`);
  return Response.json({ deleted: true });
}
