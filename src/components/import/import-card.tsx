"use client";

import { useId, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useFormatter, useTranslations } from "next-intl";
import { Archive, ExternalLink } from "lucide-react";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { readZip } from "@/lib/zip-reader";
import { isSkippableExportFile, nightsFromExport, sessionsFromExport, type ImportedSession } from "@/lib/polar-export";
import type { NightHistory } from "@/lib/night-history";
import { VOLT } from "@/lib/metric-colors";

const card = { background: "var(--surface)", border: "1px solid var(--border)" };

type Found = { sessions: ImportedSession[]; nights: NightHistory; nightCount: number; unknown: string[]; skipped: number; failed: number; already: number };
type Stage = { kind: "idle" } | { kind: "reading"; done: number; total: number } | { kind: "preview"; found: Found } | { kind: "uploading"; done: number; total: number } | { kind: "done"; added: number; nights: number } | { kind: "error"; text: string };

/** Settings: import your full history from Polar's data export ZIP. */
export function ImportCard() {
  const t = useTranslations("import");
  const format = useFormatter();
  const ids = useId();
  const { workouts, refreshImported } = useDashboard();
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const toast = useToast();

  async function read(file: File) {
    try {
      const entries = (await readZip(file)).filter((e) => e.name.toLowerCase().endsWith(".json"));
      const found: Found = { sessions: [], nights: {}, nightCount: 0, unknown: [], skipped: 0, failed: 0, already: 0 };
      // Skip sessions Polar's API already gives us; earlier imports are replaced, so re-importing can fill in more.
      const have = new Set(workouts.filter((w) => !w.id.startsWith("imp:")).map((w) => w.startTime.slice(0, 16)));
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        if (i % 10 === 0) setStage({ kind: "reading", done: i, total: entries.length });
        if (isSkippableExportFile(e.name.split("/").pop() ?? e.name)) {
          found.skipped++;
          continue;
        }
        try {
          const json = JSON.parse(await e.read());
          const base = e.name.split("/").pop() ?? e.name;
          let used = false;
          if (/training[-_]session/i.test(base) || (json && typeof json === "object" && "exercises" in json)) {
            const s = sessionsFromExport(json);
            s.forEach((x) => (have.has(x.w.startTime.slice(0, 16)) ? found.already++ : found.sessions.push(x)));
            used = s.length > 0;
          }
          const n = nightsFromExport(json, found.nights);
          if (n.found) {
            found.nights = n.history;
            found.nightCount += n.found;
            used = true;
          }
          if (!used) found.unknown.push(base);
        } catch {
          found.failed++;
        }
      }
      setStage({ kind: "preview", found });
    } catch (err) {
      setStage({ kind: "idle" });
      toast({ text: err instanceof Error && err.message === "not-a-zip" ? t("notZip") : t("readFailed"), tone: "error" });
    }
  }

  async function upload(found: Found) {
    const batches: ImportedSession[][] = [];
    for (let i = 0; i < found.sessions.length; i += 150) batches.push(found.sessions.slice(i, i + 150));
    let added = 0;
    let nights = 0;
    const total = batches.length + 1;
    try {
      for (let i = 0; i < batches.length; i++) {
        setStage({ kind: "uploading", done: i, total });
        const r = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessions: batches[i] }) });
        if (!r.ok) throw new Error();
        added += ((await r.json()) as { added: number }).added;
      }
      setStage({ kind: "uploading", done: batches.length, total });
      if (Object.keys(found.nights).length) {
        const r = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nights: found.nights }) });
        if (!r.ok) throw new Error();
        nights = ((await r.json()) as { nights: number }).nights;
      }
      await refreshImported();
      setStage({ kind: "done", added, nights });
      toast({ text: t("done", { added, nights }) });
    } catch {
      setStage({ kind: "idle" });
      toast({ text: t("uploadFailed"), tone: "error" });
    }
  }

  async function removeAll() {
    if (!window.confirm(t("removeConfirm"))) return;
    const r = await fetch("/api/import", { method: "DELETE" }).catch(() => null);
    await refreshImported();
    setStage({ kind: "idle" });
    toast(r?.ok ? { text: t("removed") } : { text: t("removeFailed"), tone: "error" });
  }

  const range = (s: ImportedSession[]) => {
    if (!s.length) return "";
    const dates = s.map((x) => x.w.startTime).sort();
    const f = (d: string) => format.dateTime(new Date(d.slice(0, 10) + "T12:00:00"), { month: "short", year: "numeric" });
    return t("range", { from: f(dates[0]), to: f(dates[dates.length - 1]) });
  };
  const importedCount = workouts.filter((w) => w.id.startsWith("imp:")).length;

  return (
    <section id="import" aria-labelledby={`${ids}-t`} className="rounded-2xl p-6 sm:p-8 scroll-mt-24" style={card}>
      <h2 id={`${ids}-t`} className="font-display text-lg font-bold mb-1 flex items-center gap-2" style={{ color: "var(--text)" }}>
        <Archive size={18} aria-hidden="true" />
        {t("title")}
      </h2>
      <p className="text-[13px] mb-4" style={{ color: "var(--text-dim)" }}>{t("hint")}</p>
      <ol className="list-decimal pl-5 text-[14px] grid gap-1.5 mb-5" style={{ color: "var(--text-dim)" }}>
        <li>
          {t("step1")}{" "}
          <a href="https://account.polar.com" target="_blank" rel="noopener noreferrer" className="font-semibold inline-flex items-center gap-1" style={{ color: "var(--accent-text)" }}>
            account.polar.com <ExternalLink size={12} aria-hidden="true" /><span className="sr-only">{t("newTab")}</span>
          </a>
        </li>
        <li>{t("step2")}</li>
        <li>{t("step3")}</li>
      </ol>

      {(stage.kind === "idle" || stage.kind === "done" || stage.kind === "error") && (
        <div className="flex flex-wrap gap-2.5 items-center">
          <label htmlFor={`${ids}-f`} className="press inline-flex items-center min-h-[44px] px-5 rounded-full text-[14px] font-bold cursor-pointer" style={{ background: VOLT, color: "#16202a" }}>
            {t("choose")}
          </label>
          <input
            id={`${ids}-f`}
            type="file"
            accept=".zip,application/zip"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) {
                setStage({ kind: "reading", done: 0, total: 0 });
                void read(f);
              }
            }}
          />
          {importedCount > 0 && (
            <button type="button" onClick={removeAll} className="press min-h-[44px] px-5 rounded-full text-[14px] font-semibold cursor-pointer" style={{ border: "1px solid var(--border)", color: "var(--text)" }}>
              {t("remove", { n: importedCount })}
            </button>
          )}
        </div>
      )}

      <div role="status" aria-live="polite" className="mt-4 text-[14px]" style={{ color: "var(--text-dim)" }}>
        {stage.kind === "reading" && t("reading", { done: stage.done, total: stage.total })}
        {stage.kind === "uploading" && t("uploading", { done: stage.done, total: stage.total })}
        {stage.kind === "idle" && importedCount > 0 && t("have", { n: importedCount })}
      </div>

      {stage.kind === "preview" && (
        <div className="mt-2 rounded-2xl p-4 grid gap-2" style={{ background: "var(--surface-light)" }}>
          <p className="m-0 text-[15px] font-semibold" style={{ color: "var(--text)" }}>{t("foundTitle")}</p>
          <ul className="m-0 pl-5 text-[14px] grid gap-1" style={{ color: "var(--text-dim)" }}>
            <li>{t("foundSessions", { n: stage.found.sessions.length })} {range(stage.found.sessions)}</li>
            <li>{t("foundRoutes", { n: stage.found.sessions.filter((x) => x.r).length })}</li>
            <li>{t("foundNights", { n: Object.keys(stage.found.nights).length })}</li>
            {stage.found.already > 0 && <li>{t("foundAlready", { n: stage.found.already })}</li>}
            {stage.found.unknown.length > 0 && <li>{t("foundUnknown", { n: stage.found.unknown.length, examples: stage.found.unknown.slice(0, 3).join(", ") })}</li>}
            {stage.found.skipped > 0 && <li>{t("foundSkipped", { n: stage.found.skipped })}</li>}
            {stage.found.failed > 0 && <li>{t("foundFailed", { n: stage.found.failed })}</li>}
          </ul>
          <div className="flex gap-2.5 flex-wrap mt-1">
            <button type="button" disabled={!stage.found.sessions.length && !Object.keys(stage.found.nights).length} onClick={() => upload(stage.found)} className="press min-h-[44px] px-5 rounded-full text-[14px] font-bold cursor-pointer disabled:opacity-50" style={{ background: VOLT, color: "#16202a" }}>
              {t("import")}
            </button>
            <button type="button" onClick={() => setStage({ kind: "idle" })} className="press min-h-[44px] px-5 rounded-full text-[14px] font-semibold cursor-pointer" style={{ border: "1px solid var(--border)", color: "var(--text)" }}>
              {t("cancel")}
            </button>
          </div>
          <p className="m-0 text-[12px]" style={{ color: "var(--text-muted)" }}>{t("privacy")}</p>
        </div>
      )}
    </section>
  );
}
