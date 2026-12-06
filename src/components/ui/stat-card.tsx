import type { Delta } from "@/lib/formatters";

interface StatCardProps {
  label: string;
  value: string | number;
  unit?: string;
  color?: string;
  sub?: string;
  delta?: Delta | null;
}

/** Flat metric card: a dot in the metric's colour, big italic number, better/worse pill. */
export function StatCard({ label, value, unit, color = "#12B3A0", sub, delta }: StatCardProps) {
  return (
    <div
      className="rounded-2xl p-5 card-hover"
      style={{ background: "var(--surface)", border: "1px solid var(--border)" }}
    >
      <div className="eyebrow flex items-center gap-2 mb-2.5" style={{ color: "var(--text-dim)" }}>
        <span aria-hidden="true" className="h-2 w-2 rounded-full shrink-0" style={{ background: color }} />
        {label}
      </div>
      <div className="font-numeric text-[34px] leading-none" style={{ color: "var(--text)" }}>
        {value}
        {unit && (
          <span className="text-[13px] font-semibold not-italic ml-1.5" style={{ color: "var(--text-dim)", fontStretch: "100%" }}>
            {unit}
          </span>
        )}
      </div>
      {delta && <DeltaBadge delta={delta} />}
      {sub && <div className="text-[12px] mt-2" style={{ color: "var(--text-dim)" }}>{sub}</div>}
    </div>
  );
}

function DeltaBadge({ delta }: { delta: Delta }) {
  const isFlat = Math.abs(delta.pct) < 1;
  const isGood = !isFlat && delta.pct > 0 === delta.favorable;
  const arrow = isFlat ? "→" : delta.pct > 0 ? "↑" : "↓";
  // Text colours that pass 4.5:1 on the glass in both themes (via CSS vars).
  const color = isFlat ? "var(--text-dim)" : isGood ? "var(--good-text)" : "var(--bad-text)";
  const meaning = isFlat ? "no change" : isGood ? "better" : "worse";

  return (
    <div
      className="inline-flex items-center mt-3 px-2.5 py-0.5 rounded-full text-[12px] font-bold"
      style={{ color, background: "var(--surface-light)" }}
    >
      <span aria-hidden="true">{arrow}&nbsp;</span>
      {Math.abs(delta.pct).toFixed(0)}% {delta.label}
      <span className="sr-only"> ({meaning})</span>
    </div>
  );
}
