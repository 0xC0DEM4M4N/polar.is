import { getKV } from "@/lib/kv";

// Slicing raw UTF-16 units (String.slice) can cut a multi-codepoint emoji
// in half — skin-tone modifiers and ZWJ sequences are more than 2 units —
// corrupting the stored avatar. Segmenting by grapheme keeps whole emoji intact.
function firstGraphemes(text: string, count: number): string {
  const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  return Array.from(segmenter.segment(text), (s) => s.segment).slice(0, count).join("");
}

function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  header.split(";").forEach((c) => {
    const [k, v] = c.trim().split("=");
    if (k) cookies[k] = v ? decodeURIComponent(v) : "";
  });
  return cookies;
}

export async function GET(request: Request) {
  const kv = getKV();

  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = cookies.polar_session;

  if (!sessionId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const sessionJson = await kv.get(sessionId);
  if (!sessionJson) {
    return Response.json({ error: "Session expired" }, { status: 401 });
  }

  const session = JSON.parse(sessionJson) as { user?: string };
  const userId = session.user;
  if (!userId) {
    return Response.json({ error: "No user ID" }, { status: 400 });
  }

  const profileJson = await kv.get(`profile:${userId}`);
  if (!profileJson) {
    return Response.json({ name: "Polar User", avatar: "🧑", userId });
  }
  return Response.json(JSON.parse(profileJson));
}

export async function POST(request: Request) {
  const kv = getKV();

  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = cookies.polar_session;

  if (!sessionId) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const sessionJson = await kv.get(sessionId);
  if (!sessionJson) {
    return Response.json({ error: "Session expired" }, { status: 401 });
  }

  const session = JSON.parse(sessionJson) as { user?: string };
  const userId = session.user;
  if (!userId) {
    return Response.json({ error: "No user ID" }, { status: 400 });
  }

  try {
    const body = (await request.json()) as {
      name?: string;
      avatar?: string;
      colorFrom?: string;
      colorTo?: string;
      heightCm?: number | null;
      targetWeightKg?: number | null;
    };

    // Callers (e.g. the Body tab's height/target-weight form) only send the
    // fields they're changing, not the whole profile — merge onto whatever
    // is already stored instead of defaulting everything else back to
    // "Polar User"/mint green and silently wiping it out.
    const existingJson = await kv.get(`profile:${userId}`);
    const existing = existingJson ? (JSON.parse(existingJson) as Record<string, unknown>) : {};

    const heightCm =
      body.heightCm === null
        ? undefined
        : body.heightCm != null
          ? Math.min(250, Math.max(100, Number(body.heightCm)))
          : (existing.heightCm as number | undefined);
    const targetWeightKg =
      body.targetWeightKg === null
        ? undefined
        : body.targetWeightKg != null
          ? Math.min(500, Math.max(20, Number(body.targetWeightKg)))
          : (existing.targetWeightKg as number | undefined);

    const profile = {
      name: body.name !== undefined ? body.name.trim().slice(0, 50) || "Polar User" : (existing.name as string) || "Polar User",
      avatar:
        body.avatar !== undefined
          ? /^(preset:[a-z]{2,12}|photo|initial)$/.test(body.avatar)
            ? body.avatar
            : firstGraphemes(body.avatar.trim(), 1) || "initial"
          : (existing.avatar as string) || "initial",
      photoVersion: existing.photoVersion as number | undefined,
      colorFrom: body.colorFrom !== undefined ? body.colorFrom.trim().slice(0, 7) || "#5DCAA5" : (existing.colorFrom as string) || "#5DCAA5",
      colorTo: body.colorTo !== undefined ? body.colorTo.trim().slice(0, 7) || "#1D9E75" : (existing.colorTo as string) || "#1D9E75",
      heightCm,
      targetWeightKg,
      userId,
      updatedAt: new Date().toISOString(),
    };

    await kv.put(`profile:${userId}`, JSON.stringify(profile), {
      expirationTtl: 31536000,
    });
    return Response.json(profile);
  } catch {
    return Response.json({ error: "Invalid profile data" }, { status: 400 });
  }
}
