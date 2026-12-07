// @ts-nocheck -- wraps the worker that `opennextjs-cloudflare build` generates.
/**
 * The deployed Worker: the Next.js app (OpenNext's worker) plus two extras
 * that need Cloudflare-only features:
 *  - a Sunday cron that sends the weekly email
 *  - POST /api/email/send-test, so Settings can send you a sample
 * The email content is built by the app at /api/email/build; this file only sends it.
 */
import { EmailMessage } from "cloudflare:email";
import handler from "./.open-next/worker.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const FROM = "weekly@hannahredmond.co.uk";

function b64(s) {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/.{76}/g, "$&\r\n");
}

function mime({ to, subject, text, html }) {
  const boundary = "polaris-" + crypto.randomUUID();
  const subj = `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(subject)))}?=`;
  return [
    `From: polar.is <${FROM}>`,
    `To: ${to}`,
    `Subject: ${subj}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@hannahredmond.co.uk>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

async function sendAll(env, emails) {
  let sent = 0;
  for (const e of emails) {
    await env.EMAIL.send(new EmailMessage(FROM, e.to, mime(e)));
    sent++;
  }
  return sent;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/email/send-test" && request.method === "POST") {
      const built = await handler.fetch(new Request(new URL("/api/email/build", url), { method: "POST", headers: request.headers }), env, ctx);
      if (!built.ok) return built;
      const { emails } = await built.json();
      try {
        return Response.json({ sent: await sendAll(env, emails) });
      } catch (err) {
        return Response.json({ error: String(err?.message || err) }, { status: 502 });
      }
    }
    return handler.fetch(request, env, ctx);
  },

  async scheduled(_controller, env, ctx) {
    const token = crypto.randomUUID();
    await env.POLAR_SESSIONS.put("cron-token", token, { expirationTtl: 600 });
    const origin = new URL(env.REDIRECT_URI).origin;
    const built = await handler.fetch(new Request(`${origin}/api/email/build`, { method: "POST", headers: { "x-cron-token": token } }), env, ctx);
    if (!built.ok) return;
    const { emails } = await built.json();
    ctx.waitUntil(sendAll(env, emails));
  },
};
