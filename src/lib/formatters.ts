export function fmtHours(decimal: number): string {
  const h = Math.floor(decimal);
  const m = Math.round((decimal - h) * 60);
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function fmtNumber(n: number): string {
  return n.toLocaleString();
}

export function decToHHMM(dec: number): string {
  const h = Math.floor(dec);
  const m = Math.round((dec - h) * 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

export function avg(arr: number[]): number {
  const v = arr.filter((x) => x != null && !isNaN(x));
  if (!v.length) return 0;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

export interface Delta {
  pct: number;
  favorable: boolean;
  label: string;
}

export function pctDelta(current: number, previous: number, favorable: boolean, label = "vs yesterday"): Delta | null {
  if (!previous) return null;
  return { pct: ((current - previous) / previous) * 100, favorable, label };
}

// Compares the average of the most recent 7 values against the 7 before
// them, so a stat can show "+4% vs last week" once enough history is loaded.
export function weekOverWeekDelta(values: number[], favorable: boolean): Delta | null {
  const clean = values.filter((v) => v != null && !isNaN(v));
  if (clean.length < 14) return null;
  const last7 = avg(clean.slice(-7));
  const prev7 = avg(clean.slice(-14, -7));
  return pctDelta(last7, prev7, favorable, "vs last week");
}

export function getDays(range: number, end?: string): string[] {
  const days: string[] = [];
  const e = end ? new Date(end) : new Date();
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(e);
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split("T")[0]);
  }
  return days;
}

// Inclusive day count between two YYYY-MM-DD dates, so a custom range
// picker's from/to can be turned into the same "N days ending on X" shape
// getDays already expects.
export function daysBetween(from: string, to: string): number {
  const start = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000);
  return Math.max(1, diff + 1);
}
