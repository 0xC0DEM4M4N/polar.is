"use client";

import { useTranslations } from "next-intl";

export interface RadarSeries {
  key: string;
  label: string;
  values: (number | null)[];
  stroke: string;
  fill: string;
  width: number;
  dash?: string;
}

const CX = 200;
const CY = 190;
const R = 130;
const MAX = 1.6;

/**
 * The radar: each spoke is a metric scaled to your normal (the dashed ring is
 * 100%). Spoke labels are buttons: pick two to compare them below.
 */
export function Radar({
  labels,
  series,
  picked,
  onPick,
}: {
  labels: { id: string; text: string }[];
  series: RadarSeries[];
  picked: string[];
  onPick: (id: string) => void;
}) {
  const t = useTranslations("trends");
  const n = labels.length;
  const pt = (i: number, v: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const r = (R * Math.min(v, MAX)) / MAX;
    return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const;
  };
  const poly = (vals: (number | null)[]) =>
    vals.map((v, i) => pt(i, v ?? 1).map((x) => x.toFixed(1)).join(",")).join(" ");

  return (
    <svg viewBox="-20 -10 440 400" className="w-full max-w-[460px] mx-auto block" role="group" aria-label={t("radarAria")}>
      {[0.5, 1, 1.5].map((f) => (
        <polygon key={f} points={poly(labels.map(() => f))} fill="none" stroke="var(--border)" strokeWidth={f === 1 ? 0 : 1} />
      ))}
      {labels.map((_, i) => {
        const [x, y] = pt(i, 1.5);
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--border)" strokeWidth={1} />;
      })}
      {series.map((s) => (
        <polygon key={s.key} points={poly(s.values)} fill={s.fill} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinejoin="round" />
      ))}
      {series[series.length - 1]?.values.map((v, i) => {
        if (v == null) return null;
        const [x, y] = pt(i, v);
        return <circle key={i} cx={x} cy={y} r={3.5} fill={series[series.length - 1].stroke} />;
      })}
      <text x={CX + 4} y={CY - R / MAX + 13} fontSize="10" fill="var(--text-muted)">100%</text>
      {labels.map((l, i) => {
        const [x, y] = pt(i, 1.86);
        const anchor = Math.abs(x - CX) < 6 ? "middle" : x > CX ? "start" : "end";
        const on = picked.includes(l.id);
        return (
          <g
            key={l.id}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={t("pickSpoke", { metric: l.text })}
            onClick={() => onPick(l.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(l.id);
              }
            }}
            className="cursor-pointer radar-label"
          >
            <text x={x} y={y + 4} textAnchor={anchor} fontSize="12.5" fontWeight={on ? 800 : 600} fill={on ? "var(--accent-text)" : "var(--text-dim)"} textDecoration={on ? "underline" : undefined}>
              {l.text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
