"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useFormatter, useTranslations } from "next-intl";
import { Check, Copy, ExternalLink, Smartphone } from "lucide-react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { VOLT } from "@/lib/metric-colors";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

/** Optional: sessions from Headspace (via Health Connect) through the HC Webhook app. */
export function HealthConnectCard() {
  const t = useTranslations("relax.hc");
  const format = useFormatter();
  const { mindful, isDemo } = useDashboard();
  const { connection } = mindful;
  const [creds, setCreds] = useState<{ key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function createKey() {
    setBusy(true);
    try {
      const r = await fetch("/api/mindful/key", { method: "POST" });
      if (!r.ok) throw new Error();
      setCreds((await r.json()) as { key: string; url: string });
      await mindful.refresh();
    } catch {
      toast({ text: t("error"), tone: "error" });
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    setBusy(true);
    const r = await fetch("/api/mindful/key", { method: "DELETE" }).catch(() => null);
    toast(r?.ok ? { text: t("disconnected") } : { text: t("disconnectFailed"), tone: "error" });
    setCreds(null);
    await mindful.refresh();
    setBusy(false);
  }

  return (
    <details className="rounded-3xl p-5 sm:p-6 group" style={card} open={Boolean(creds)}>
      <summary className="flex items-center gap-3 cursor-pointer list-none">
        <span aria-hidden="true" className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "var(--surface-light)", color: "var(--text)" }}>
          <Smartphone size={18} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-display text-[17px]" style={{ color: "var(--text)" }}>{t("title")}</span>
          <span className="block text-[13px]" style={{ color: "var(--text-muted)" }}>
            {connection
              ? connection.lastSync
                ? t("lastSync", { when: format.relativeTime(new Date(connection.lastSync)), n: connection.lastCount })
                : t("waiting")
              : t("optional")}
          </span>
        </span>
        <span className="text-[13px] font-semibold" style={{ color: "var(--accent-text)" }}>
          <span className="group-open:hidden">{t("show")}</span>
          <span className="hidden group-open:inline">{t("hide")}</span>
        </span>
      </summary>

      <div className="mt-4 grid gap-3 text-[14px] leading-relaxed max-w-[70ch]" style={{ color: "var(--text-dim)" }}>
        <p className="m-0">{t("intro")}</p>
        <ol className="m-0 pl-5 grid gap-2 list-decimal marker:font-semibold">
          <li>
            {t("step1")}{" "}
            <a href="https://github.com/mcnaveen/health-connect-webhook/releases" target="_blank" rel="noopener noreferrer" className="font-semibold inline-flex items-center gap-1" style={{ color: "var(--accent-text)" }} aria-label={t("releasesAria")}>
              {t("releases")} <ExternalLink size={13} aria-hidden="true" />
            </a>
          </li>
          <li>{t("step2")}</li>
          <li>{t("step3")}</li>
          <li>{t("step4")}</li>
        </ol>

        {isDemo ? (
          <p className="m-0 text-[13px]" style={{ color: "var(--text-muted)" }}>{t("demo")}</p>
        ) : creds ? (
          <div className="grid gap-2.5 rounded-2xl p-4" style={{ background: "var(--surface-light)" }}>
            <CopyRow label={t("urlLabel")} value={creds.url} />
            <CopyRow label={t("headerLabel")} value="x-api-key" />
            <CopyRow label={t("keyLabel")} value={creds.key} />
            <p className="m-0 text-[12px]" style={{ color: "var(--text-muted)" }}>{t("keyOnce")}</p>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5 items-center">
            <button type="button" disabled={busy} onClick={createKey} className="min-h-[44px] rounded-full px-5 text-[14px] font-bold cursor-pointer disabled:opacity-60" style={{ background: VOLT, color: "#16202a" }}>
              {connection ? t("newKey") : t("createKey")}
            </button>
            {connection && (
              <button type="button" disabled={busy} onClick={revoke} className="min-h-[44px] rounded-full px-5 text-[14px] font-semibold cursor-pointer" style={{ border: "1px solid var(--border)", color: "var(--text)" }}>
                {t("disconnect")}
              </button>
            )}
          </div>
        )}
      </div>
    </details>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const t = useTranslations("relax.hc");
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="text-[12px] font-semibold w-24 shrink-0" style={{ color: "var(--text-muted)" }}>{label}</span>
      <code className="flex-1 min-w-0 truncate text-[13px] rounded-lg px-2.5 py-1.5" style={{ background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)" }}>{value}</code>
      <button
        type="button"
        aria-label={t("copy", { label })}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard blocked: the value is still selectable */
          }
        }}
        className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer shrink-0"
        style={{ color: "var(--text-dim)", border: "1px solid var(--border)" }}
      >
        {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      </button>
    </div>
  );
}
