"use client";

import { useEffect, useId, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useTranslations } from "next-intl";
import { Mail } from "lucide-react";
import { VOLT } from "@/lib/metric-colors";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/** Settings: the Sunday summary email. */
export function WeeklyEmailForm() {
  const t = useTranslations("email");
  const ids = useId();
  const [email, setEmail] = useState("");
  const [enabled, setEnabled] = useState(false);
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/email/settings")
      .then((r) => (r.ok ? (r.json() as Promise<{ email: string; enabled: boolean }>) : null))
      .then((d) => {
        if (d) {
          setEmail(d.email);
          setEnabled(d.enabled);
        }
      })
      .catch(() => {});
  }, []);

  async function save(next: { email: string; enabled: boolean }, quiet = false) {
    setBusy(true);
    const r = await fetch("/api/email/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) {
      toast({ text: t("invalid"), tone: "error" });
      return false;
    }
    if (!quiet) toast({ text: next.enabled ? t("on") : t("off") });
    return true;
  }

  async function sendTest() {
    setBusy(true);
    const ok = await save({ email, enabled }, true);
    if (!ok) return setBusy(false);
    const r = await fetch("/api/email/send-test", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (r?.ok) toast({ text: t("testSent", { email }) });
    else {
      const body = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : {};
      toast({ text: r?.status === 404 ? t("testLocal") : t("testFailed", { reason: body.error ?? "" }), tone: "error" });
    }
  }

  return (
    <section id="weekly-email" aria-labelledby={`${ids}-t`} className="rounded-2xl p-6 sm:p-8 scroll-mt-24" style={card}>
      <h2 id={`${ids}-t`} className="font-display text-lg font-bold mb-1 flex items-center gap-2" style={{ color: "var(--text)" }}>
        <Mail size={18} aria-hidden="true" />
        {t("title")}
      </h2>
      <p className="text-[13px] mb-5" style={{ color: "var(--text-dim)" }}>{t("hint")}</p>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save({ email, enabled });
        }}
      >
        <div>
          <label htmlFor={`${ids}-e`} className="text-[11px] tracking-widest uppercase block mb-1.5" style={{ color: "var(--text-muted)" }}>{t("address")}</label>
          <input
            id={`${ids}-e`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={`${ids}-n`}
            className="w-full rounded-lg px-3 min-h-[44px] text-sm"
            style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }}
          />
          <p id={`${ids}-n`} className="text-[12px] mt-1.5" style={{ color: "var(--text-muted)" }}>{t("verifyNote")}</p>
        </div>
        <label className="flex items-center gap-3 cursor-pointer min-h-[44px]">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="w-5 h-5 cursor-pointer" style={{ accentColor: VOLT }} />
          <span className="text-[14px]" style={{ color: "var(--text)" }}>{t("toggle")}</span>
        </label>
        <div className="flex gap-2.5 flex-wrap items-center">
          <button type="submit" disabled={busy} className="press min-h-[44px] px-5 rounded-full text-[14px] font-bold cursor-pointer disabled:opacity-60" style={{ background: VOLT, color: "#16202a" }}>{t("save")}</button>
          <button type="button" disabled={busy || !email} onClick={sendTest} className="press min-h-[44px] px-5 rounded-full text-[14px] font-semibold cursor-pointer disabled:opacity-50" style={{ border: "1px solid var(--border)", color: "var(--text)" }}>{t("test")}</button>
        </div>
      </form>
    </section>
  );
}
