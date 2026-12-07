import { getKV } from "@/lib/kv";
import { applyRoutePrivacy } from "@/lib/route-privacy";
import { normalizeWorkoutDetail } from "@/lib/workouts";
import { summarizeDetail, type SessionSummary } from "@/lib/session-summary";
import { mergeRecharge, mergeSleep, type NightHistory } from "@/lib/night-history";
import { simplifyRoute, type RouteLine } from "@/lib/route-overview";

const POLAR_BASE = "https://www.polaraccesslink.com";

function parseCookies(header: string | null): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  header.split(";").forEach((c) => {
    const [k, v] = c.trim().split("=");
    if (k) cookies[k] = v ? decodeURIComponent(v) : "";
  });
  return cookies;
}

async function polarRequest(
  method: string,
  polarPath: string,
  token: string,
  body?: unknown
) {
  const url = POLAR_BASE + polarPath;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (body && method !== "GET") {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body && method !== "GET" ? JSON.stringify(body) : undefined,
  });

  const contentType = res.headers.get("content-type") || "";
  let data: unknown = null;
  if (contentType.includes("application/json")) {
    data = await res.json().catch(() => null);
  } else {
    const text = await res.text().catch(() => "");
    data = { error: text || `Polar API ${res.status}` };
  }

  if (!res.ok) {
    const errMsg =
      typeof (data as Record<string, unknown>)?.error === "string"
        ? (data as Record<string, string>).error
        : typeof (data as Record<string, unknown>)?.message === "string"
        ? (data as Record<string, string>).message
        : JSON.stringify(
            (data as Record<string, unknown>)?.error ||
              (data as Record<string, unknown>)?.message ||
              data ||
              `Polar API ${res.status}`
          );
    const err = new Error(errMsg);
    (err as Error & { status: number }).status = res.status;
    (err as Error & { data: unknown }).data = data;
    throw err;
  }

  return data;
}

// userId is only known for cookie-based sessions (not bearer-token calls),
// and is needed to cache exercises fetched via Polar's transaction API —
// see fetchExercisesViaTransaction below.
async function resolveSession(request: Request): Promise<{ token: string; userId: string | null } | null> {
  const auth = request.headers.get("authorization");
  if (auth && auth.startsWith("Bearer ")) {
    return { token: auth.slice(7).trim(), userId: null };
  }

  const cookies = parseCookies(request.headers.get("cookie"));
  const sessionId = cookies.polar_session;
  if (sessionId) {
    const kv = getKV();
    const sessionJson = await kv.get(sessionId);
    if (sessionJson) {
      const session = JSON.parse(sessionJson) as { token?: string; user?: string };
      if (session.token) return { token: session.token, userId: session.user || null };
    }
  }

  return null;
}

// Polar's exercise data isn't a plain GET like sleep/activity — AccessLink
// models it as a pull transaction scoped to the numeric Polar user id (the
// x_user_id saved at login): POST /v3/users/{userId}/exercise-transactions
// creates a transaction naming the exercises available since the last
// commit, GET on the returned resource-uri lists their URLs, and PUT to
// that same resource-uri commits the transaction so Polar won't resend the
// same exercises next time. A 204 from the create step means there's
// nothing new.
async function fetchExercisesViaTransaction(token: string, userId: string): Promise<Record<string, unknown>[] | null> {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };

  const createRes = await fetch(`${POLAR_BASE}/v3/users/${userId}/exercise-transactions`, {
    method: "POST",
    headers,
  });
  if (createRes.status === 204) return null;
  if (!createRes.ok) {
    // Surface Polar's actual response body (permission/scope errors, an
    // unregistered data type, etc. all come back as 404/403 with a body
    // that explains which) instead of a bare status code.
    const detail = await createRes.text().catch(() => "");
    const err = new Error(
      `Failed to create exercise transaction (${createRes.status})${detail ? `: ${detail}` : ""}`
    );
    (err as Error & { status: number }).status = createRes.status;
    throw err;
  }

  const created = (await createRes.json()) as { "resource-uri"?: string; "transaction-id"?: number | string };
  const transactionUrl =
    created["resource-uri"] ||
    (created["transaction-id"] != null
      ? `${POLAR_BASE}/v3/users/${userId}/exercise-transactions/${created["transaction-id"]}`
      : null);
  if (!transactionUrl) {
    throw new Error("Exercise transaction created but no resource-uri/transaction-id in response");
  }

  const listRes = await fetch(transactionUrl, { headers });
  const listBody = listRes.ok ? ((await listRes.json()) as Record<string, unknown>) : {};
  const uris = (listBody.exercises ?? listBody["exercise-summaries"] ?? []) as string[];

  const exercises = await Promise.all(
    uris.map(async (uri) => {
      const res = await fetch(uri, { headers });
      return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
    })
  );

  // Commit even if some fetches failed — a retry would otherwise re-list
  // exercises we already partially have, without fixing the underlying failure.
  await fetch(transactionUrl, { method: "PUT", headers }).catch(() => {});

  return exercises.filter((e): e is Record<string, unknown> => e != null);
}

function startKey(e: Record<string, unknown>): string {
  return String(e.start_time ?? e["start-time"] ?? "").replace(/Z$/, "");
}

// Hashed string ids (GET /v3/exercises) unlock the per-exercise detail
// endpoint; numeric ids (the deprecated transaction API) don't.
function hasHashedId(e: Record<string, unknown>): boolean {
  return typeof e.id === "string" && !/^\d+$/.test(e.id);
}

// The same session can arrive from both APIs with different ids and key
// styles, so de-duplicate on start time and keep the hashed-id version.
function mergeExercises(cached: Record<string, unknown>[], fresh: Record<string, unknown>[]): Record<string, unknown>[] {
  const byStart = new Map<string, Record<string, unknown>>();
  for (const e of [...cached, ...fresh]) {
    const key = startKey(e) || String(e.id ?? "");
    if (!key) continue;
    const prev = byStart.get(key);
    if (!prev || hasHashedId(e) || !hasHashedId(prev)) byStart.set(key, e);
  }
  return Array.from(byStart.values())
    .sort((a, b) => startKey(b).localeCompare(startKey(a)))
    .slice(0, 300);
}

// GET /v3/exercises: Polar's current (non-deprecated) listing. It only
// covers the last 30 days, which is why results are merged into the
// long-lived cache rather than replacing it.
async function fetchRecentExercises(token: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(`${POLAR_BASE}/v3/exercises`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
  });
  if (!res.ok) return [];
  const body = await res.json().catch(() => null);
  return Array.isArray(body) ? (body as Record<string, unknown>[]) : [];
}

async function handleExercises(session: { token: string; userId: string | null }) {
  // Bearer-token callers have no user id, so no cache and no transaction
  // API: they get Polar's last-30-days listing as-is.
  if (!session.userId) {
    const recent = await fetchRecentExercises(session.token).catch(() => []);
    return Response.json(mergeExercises([], recent), { status: 200 });
  }

  const kv = getKV();
  const cacheKey = `exercises-cache:${session.userId}`;

  let cached: Record<string, unknown>[] = [];
  const cachedJson = await kv.get(cacheKey);
  if (cachedJson) cached = JSON.parse(cachedJson) as Record<string, unknown>[];

  let fresh: Record<string, unknown>[] = [];
  let failure: unknown = null;
  const [recent, transaction] = await Promise.allSettled([
    fetchRecentExercises(session.token),
    fetchExercisesViaTransaction(session.token, session.userId),
  ]);
  if (recent.status === "fulfilled") fresh = fresh.concat(recent.value);
  if (transaction.status === "fulfilled" && transaction.value) fresh = fresh.concat(transaction.value);
  if (transaction.status === "rejected" && recent.status !== "fulfilled") failure = transaction.reason;

  if (fresh.length) {
    const merged = mergeExercises(cached, fresh);
    await kv.put(cacheKey, JSON.stringify(merged), { expirationTtl: 31536000 });
    cached = merged;
  } else if (failure && !cached.length) {
    // A committed transaction can't be re-fetched, so if we have a cache,
    // prefer stale data over surfacing a transient error to the dashboard.
    const status = (failure as Error & { status: number }).status || 500;
    return Response.json({ error: (failure as Error).message }, { status });
  }

  return Response.json(cached, {
    status: 200,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
  });
}

// One session with samples, heart-rate zones and GPS route. Polar only
// serves this for 30 days after upload, so it's kept in KV once fetched:
// a session you've opened stays fully viewable after Polar drops it.
async function handleExerciseDetail(session: { token: string; userId: string | null }, id: string) {
  if (!/^[A-Za-z0-9]{1,64}$/.test(id)) {
    return Response.json({ error: "Invalid exercise id" }, { status: 400 });
  }
  const kv = session.userId ? getKV() : null;
  const cacheKey = `exercise-detail:${session.userId}:${id}`;
  if (kv) {
    // The local-dev stand-in implements this too; the cast just picks the real signature.
    const { value: cached, metadata } = await (kv as KVNamespace).getWithMetadata<SessionSummary>(cacheKey);
    if (cached) {
      // Idempotent: copies cached before privacy zones existed get trimmed now.
      const safe = applyRoutePrivacy(JSON.parse(cached) as Record<string, unknown>);
      // Copies cached before summaries existed get one now.
      if (!metadata || metadata.v !== 1) await storeDetail(kv, cacheKey, safe);
      return Response.json(safe, { status: 200 });
    }
  }

  const res = await fetch(`${POLAR_BASE}/v3/exercises/${id}?samples=true&zones=true&route=true`, {
    headers: { Authorization: `Bearer ${session.token}`, Accept: "application/json" },
  });
  if (!res.ok) {
    return Response.json(
      { error: res.status === 404 ? "not-available" : `Polar API ${res.status}` },
      { status: res.status === 404 ? 404 : 502 }
    );
  }
  // Privacy zone first, so the start and finish of the route are never stored.
  const safe = applyRoutePrivacy((await res.json()) as Record<string, unknown>);
  if (kv) await storeDetail(kv, cacheKey, safe);
  return Response.json(safe, { status: 200 });
}

// The full detail as the value, and its small summary (best efforts, zone
// split, route fingerprint) as metadata, so one KV list call returns every
// session's summary without loading any samples.
async function storeDetail(kv: ReturnType<typeof getKV>, key: string, raw: Record<string, unknown>) {
  const detail = normalizeWorkoutDetail(raw);
  const metadata = detail ? summarizeDetail(detail) : undefined;
  await kv.put(key, JSON.stringify(raw), { expirationTtl: 31536000, metadata });
}

// Every stored session's summary, keyed by exercise id.
async function handleExerciseSummaries(session: { token: string; userId: string | null }) {
  if (!session.userId) return Response.json({}, { status: 200 });
  const kv = getKV();
  const prefix = `exercise-detail:${session.userId}:`;
  const out: Record<string, SessionSummary> = {};
  let cursor: string | undefined;
  do {
    const page = (await kv.list<SessionSummary>({ prefix, cursor })) as {
      keys: { name: string; metadata?: SessionSummary }[];
      list_complete: boolean;
      cursor?: string;
    };
    for (const k of page.keys) if (k.metadata?.v === 1) out[k.name.slice(prefix.length)] = k.metadata;
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return Response.json(out, { status: 200 });
}

export async function GET(request: Request) {
  return handleProxy(request);
}

export async function POST(request: Request) {
  return handleProxy(request);
}

async function handleProxy(request: Request) {
  const url = new URL(request.url);
  const pathSegments = url.pathname.replace("/api/proxy/", "").split("/");
  const path = "/api/" + pathSegments.join("/");

  const pathMap: Record<string, string> = {
    "/api/register": "/v3/users",
    "/api/user-info": "/v3/users",
    "/api/sleep": "/v3/users/sleep",
    "/api/nightly-recharge": "/v3/users/nightly-recharge",
    "/api/heart-rate": "/v3/users/continuous-heart-rate",
    "/api/activity": "/v3/users/activities",
    "/api/activity-samples": "/v3/users/activities/samples",
    "/api/exercises": "/v3/users/exercise-transactions",
    "/api/cardio-load": "/v3/users/cardio-load",
  };

  let polarPath = pathMap[path] || "/v3" + path.replace("/api", "");

  if (path === "/api/heart-rate") {
    // Polar's continuous-heart-rate endpoint requires a from/to range —
    // default to today when the caller doesn't pass a date, instead of
    // forwarding a range-less request that Polar rejects with a 400.
    const dateParam = url.searchParams.get("date") || new Date().toISOString().split("T")[0];
    const cleanDate = dateParam.includes("-")
      ? dateParam
      : `${dateParam.slice(0, 4)}-${dateParam.slice(4, 6)}-${dateParam.slice(6, 8)}`;
    const nextDate = new Date(cleanDate + "T00:00:00");
    nextDate.setDate(nextDate.getDate() + 1);
    const toDate = nextDate.toISOString().split("T")[0];
    url.searchParams.delete("date");
    url.searchParams.set("from", cleanDate);
    url.searchParams.set("to", toDate);
  }

  if (
    ["/api/sleep", "/api/nightly-recharge", "/api/activity", "/api/activity-samples"].includes(path)
  ) {
    url.searchParams.delete("from");
    url.searchParams.delete("to");
  }

  const session = await resolveSession(request);
  if (!session) {
    return Response.json(
      { error: "Missing authentication. Please log in." },
      { status: 401 }
    );
  }
  const token = session.token;

  if (path === "/api/exercises" && request.method === "GET") {
    return handleExercises(session);
  }
  if (path === "/api/route-overview" && request.method === "GET") {
    return handleRouteOverview(session);
  }
  if (path === "/api/exercise-summaries" && request.method === "GET") {
    return handleExerciseSummaries(session);
  }
  const detailMatch = /^\/api\/exercises\/([^/]+)$/.exec(path);
  if (detailMatch && request.method === "GET") {
    return handleExerciseDetail(session, detailMatch[1]);
  }

  try {
    let body: unknown = undefined;
    if (request.method !== "GET") {
      try {
        body = await request.json();
      } catch {
        /* no body */
      }
    }

    if (body && typeof body === "object" && "memberId" in (body as Record<string, unknown>)) {
      body = { ...(body as Record<string, unknown>), "member-id": (body as Record<string, unknown>).memberId };
      delete (body as Record<string, unknown>).memberId;
    }

    if (path === "/api/register" && body) {
      try {
        const data = await polarRequest(request.method, polarPath, token, body);
        return Response.json(
          { registered: true, ...(typeof data === "object" ? data : {}) },
          { status: 200, headers: { "Access-Control-Allow-Origin": "*" } }
        );
      } catch (err) {
        if ((err as Error & { status: number }).status === 409) {
          return Response.json(
            { registered: true, alreadyExists: true },
            { status: 200, headers: { "Access-Control-Allow-Origin": "*" } }
          );
        }
        throw err;
      }
    }

    const data = await polarRequest(
      request.method,
      polarPath + url.search,
      token,
      body
    );
    if (session.userId && request.method === "GET" && (path === "/api/sleep" || path === "/api/nightly-recharge")) {
      await saveNights(session.userId, path, data);
    }
    return Response.json(data, {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    const msg =
      typeof (err as Error).message === "string"
        ? (err as Error).message
        : JSON.stringify(
            (err as Error).message ||
              (err as Error & { data: unknown }).data ||
              err
          );
    return Response.json(
      { error: msg },
      {
        status: (err as Error & { status: number }).status || 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}

/** Keep each night's HRV and sleep figures beyond Polar's ~28-day window. */
async function saveNights(userId: string, path: string, data: unknown) {
  try {
    const kv = getKV();
    const key = `nights:${userId}`;
    const json = await kv.get(key);
    const h: NightHistory = json ? JSON.parse(json) : {};
    const next = path === "/api/sleep" ? mergeSleep(h, data) : mergeRecharge(h, data);
    const out = JSON.stringify(next);
    if (out !== json) await kv.put(key, out);
  } catch {
    /* history is a nice-to-have; never fail the request over it */
  }
}

/**
 * Every saved session's route, simplified, for the all-routes heatmap.
 * Built from the details already saved in KV and cached until that set changes.
 */
async function handleRouteOverview(session: { token: string; userId: string | null }) {
  if (!session.userId) return Response.json({ routes: [] });
  const kv = getKV();
  const prefix = `exercise-detail:${session.userId}:`;
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = (await kv.list({ prefix, cursor })) as { keys: { name: string }[]; list_complete: boolean; cursor?: string };
    names.push(...page.keys.map((k) => k.name));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);

  const cacheKey = `route-overview:${session.userId}`;
  const cached = await kv.get(cacheKey);
  const cachedData = cached ? (JSON.parse(cached) as { n: number; routes: RouteLine[] }) : null;
  if (cachedData && cachedData.n === names.length) return Response.json({ routes: cachedData.routes });

  const have = new Map((cachedData?.routes ?? []).map((r) => [r.id, r]));
  const routes: RouteLine[] = [];
  for (const name of names) {
    const raw = await kv.get(name);
    if (!raw) continue;
    const d = normalizeWorkoutDetail(JSON.parse(raw));
    if (!d) continue;
    const line = have.get(d.id) ?? simplifyRoute(d);
    if (line) routes.push(line);
  }
  await kv.put(cacheKey, JSON.stringify({ n: names.length, routes }));
  return Response.json({ routes });
}
