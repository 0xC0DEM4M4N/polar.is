"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { GROUP_COLORS, PRESET_VIEWS, TREND_METRICS, type TrendGroup } from "@/lib/trends";
import type { TrendSettings } from "@/components/trends/use-trend-settings";

const GROUPS: TrendGroup[] = ["sleep", "recovery", "activity", "training", "mind", "body"];

/** The Customise panel: spokes, overlays and saved views. A modal dialog. */
export function CustomiseDialog({
  open,
  onClose,
  settings,
  update,
  available,
}: {
  open: boolean;
  onClose: () => void;
  settings: TrendSettings;
  update: (p: Partial<TrendSettings>) => void;
  available: Set<string>;
}) {
  const t = useTranslations("trends");
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const toast = useToast();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const toggle = (id: string) => {
    const has = settings.spokes.includes(id);
    if (!has && settings.spokes.length >= 10) return;
    const spokes = has ? settings.spokes.filter((s) => s !== id) : [...settings.spokes, id];
    update({ spokes, view: "custom" });
  };
  const chooseView = (key: string, spokes: string[]) => update({ spokes, view: key });
  const views = [
    ...Object.entries(PRESET_VIEWS).map(([k, s]) => ({ key: k, label: t(`views.${k}`), spokes: s })),
    ...settings.saved.map((v) => ({ key: `saved:${v.name}`, label: v.name, spokes: v.spokes })),
  ];

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="customise-title"
      className="trends-drawer m-0 ml-auto h-full max-h-none w-full max-w-[520px] p-0 border-0"
      style={{ background: "var(--surface)", color: "var(--text)" }}
    >
      <div className="p-6 sm:p-7 grid gap-6">
        <div className="flex justify-between items-center">
          <h2 id="customise-title" className="font-display text-[26px]">{t("customise")}</h2>
          <button type="button" onClick={onClose} aria-label={t("close")} className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer" style={{ border: "1px solid var(--border)" }}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <section className="grid gap-2.5">
          <h3 className="text-[15px] font-bold">{t("savedViews")}</h3>
          <div className="flex flex-wrap gap-2">
            {views.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={settings.view === v.key}
                onClick={() => chooseView(v.key, v.spokes)}
                className={`pill min-h-[40px] px-4 rounded-full text-[13px] font-semibold cursor-pointer ${settings.view === v.key ? "pill-active" : ""}`}
                style={settings.view === v.key ? undefined : { border: "1px solid var(--border)" }}
              >
                {v.label}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2 flex-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim().slice(0, 30);
              if (!n) return;
              update({ saved: [...settings.saved.filter((s) => s.name !== n), { name: n, spokes: settings.spokes }], view: `saved:${n}` });
              setName("");
              toast({ text: t("viewSaved", { name: n }) });
            }}
          >
            <label htmlFor="view-name" className="sr-only">{t("viewName")}</label>
            <input id="view-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("viewName")} className="flex-1 min-w-[160px] min-h-[40px] rounded-full px-4 text-[14px]" style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text)" }} />
            <button type="submit" className="min-h-[40px] px-4 rounded-full text-[13px] font-semibold cursor-pointer" style={{ border: "1px dashed var(--text-muted)" }}>{t("saveView")}</button>
          </form>
        </section>

        <section className="grid gap-3.5">
          <div className="flex justify-between items-baseline">
            <h3 className="text-[15px] font-bold">{t("spokes")}</h3>
            <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{t("spokesCount", { n: settings.spokes.length })}</span>
          </div>
          {GROUPS.map((g) => (
            <fieldset key={g} className="border-0 m-0 p-0">
              <legend className="flex items-center gap-2 text-[12px] font-bold tracking-wider uppercase mb-2" style={{ color: "var(--text-muted)" }}>
                <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ background: GROUP_COLORS[g] }} />
                {t(`groups.${g}`)}
              </legend>
              <div className="flex flex-wrap gap-2">
                {TREND_METRICS.filter((m) => m.group === g).map((m) => {
                  const on = settings.spokes.includes(m.id);
                  const has = available.has(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 min-h-[40px] px-3 rounded-xl text-[14px] cursor-pointer"
                      style={on ? { background: "color-mix(in srgb, var(--accent-text) 10%, var(--surface))", border: "1.5px solid var(--accent-text)", fontWeight: 600 } : { border: "1px solid var(--border)", color: has ? "var(--text-dim)" : "var(--text-muted)" }}
                    >
                      <input type="checkbox" checked={on} onChange={() => toggle(m.id)} className="w-4 h-4" style={{ accentColor: "var(--accent-text)" }} />
                      {t(`metrics.${m.id}`)}
                      {!has && <span className="text-[11px]">({t("noData")})</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </section>

        <section className="grid gap-2.5">
          <h3 className="text-[15px] font-bold">{t("onRadar")}</h3>
          <p className="text-[13px] m-0" style={{ color: "var(--text-muted)" }}>{t("onRadarHint")}</p>
          {(["showPrevious", "showLastYear"] as const).map((k) => (
            <label key={k} className="flex gap-2.5 items-center min-h-[44px] px-3 rounded-xl cursor-pointer" style={{ border: "1px solid var(--border)" }}>
              <input type="checkbox" checked={settings[k]} onChange={(e) => update({ [k]: e.target.checked })} className="w-4 h-4" style={{ accentColor: "var(--accent-text)" }} />
              <span className="text-[14px] font-semibold">{t(`overlay.${k}`)}</span>
            </label>
          ))}
        </section>
      </div>
    </dialog>
  );
}
