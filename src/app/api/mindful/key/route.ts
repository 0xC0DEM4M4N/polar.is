import { getKV } from "@/lib/kv";
import { getSessionUserId } from "@/lib/session-user";
import { hashKey, newKey, type IngestLink } from "@/lib/ingest-key";

// Creates (or replaces) the private key the HC Webhook app sends with each
// sync. Only its hash is stored, so the key is shown once, here.
export async function POST(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const kv = getKV();
  const old = await kv.get(`ingest-of:${userId}`);
  if (old) await kv.delete(`ingest:${(JSON.parse(old) as IngestLink).hash}`);
  const key = newKey();
  const hash = await hashKey(key);
  const link: IngestLink = { hash, created: new Date().toISOString(), lastSync: null, lastCount: 0 };
  await kv.put(`ingest:${hash}`, userId);
  await kv.put(`ingest-of:${userId}`, JSON.stringify(link));
  const url = new URL("/api/mindful/ingest", request.url).toString();
  return Response.json({ key, url });
}

export async function DELETE(request: Request) {
  const userId = await getSessionUserId(request);
  if (!userId) return Response.json({ error: "Not authenticated" }, { status: 401 });
  const kv = getKV();
  const old = await kv.get(`ingest-of:${userId}`);
  if (old) await kv.delete(`ingest:${(JSON.parse(old) as IngestLink).hash}`);
  await kv.delete(`ingest-of:${userId}`);
  return Response.json({ revoked: true });
}
