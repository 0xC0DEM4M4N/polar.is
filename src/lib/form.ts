import type { NightHistory } from "@/lib/night-history";
import { shiftDay } from "@/lib/hrv-drivers";
import type { Workout } from "@/lib/workouts";

/**
 * Fitness, fatigue and form from Polar's training load, the way
 * TrainingPeaks and intervals.icu do it:
 *  - fitness: 42-day exponentially weighted average of daily load
 *  - fatigue: the same over 7 days
 *  - form: yesterday's fitness minus yesterday's fatigue (how fresh you are today)
 */
export interface FormDay {
  date: string;
  load: number;
  fitness: number;
  fatigue: number;
  form: number;
}

export function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formSeries(workouts: Workout[], today = todayLocal()): FormDay[] {
  const loads = new Map<string, number>();
  for (const w of workouts) {
    const d = w.startTime.slice(0, 10);
    loads.set(d, (loads.get(d) ?? 0) + (w.trainingLoad ?? 0));
  }
  const dates = [...loads.keys()].sort();
  if (!dates.length) return [];
  const kFit = 1 - Math.exp(-1 / 42);
  const kFat = 1 - Math.exp(-1 / 7);
  const out: FormDay[] = [];
  let fitness = 0;
  let fatigue = 0;
  for (let d = dates[0]; d <= today; d = shiftDay(d, 1)) {
    const form = fitness - fatigue; // freshness going into the day
    const load = loads.get(d) ?? 0;
    fitness += (load - fitness) * kFit;
    fatigue += (load - fatigue) * kFat;
    out.push({ date: d, load, fitness, fatigue, form });
  }
  return out;
}

export type FormZone = "fresh" | "neutral" | "productive" | "overreaching" | "unknown";

/** Form as a share of fitness, so the bands scale with how much you train. */
export function formZone(day: FormDay | undefined, daysOfHistory: number): FormZone {
  if (!day || daysOfHistory < 21 || day.fitness < 5) return "unknown";
  const pct = (day.form / day.fitness) * 100;
  if (pct > 10) return "fresh";
  if (pct >= -10) return "neutral";
  if (pct >= -30) return "productive";
  return "overreaching";
}

// ── Early illness warning ───────────────────────────────────────────────

export interface IllnessCheck {
  flagged: boolean;
  /** Which signals moved, on both of the last two nights. */
  signals: { rhr: number | null; hrvPct: number | null; br: number | null };
  nights: string[];
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Like Oura's Symptom Radar: resting heart rate up and either HRV down or
 * breathing rate up, two nights running, against your previous 4 weeks.
 * A nudge to take it easy, never a diagnosis.
 */
export function illnessCheck(history: NightHistory, today = todayLocal()): IllnessCheck | null {
  const dates = Object.keys(history).filter((d) => d <= today).sort();
  const last2 = dates.slice(-2);
  if (last2.length < 2 || last2[1] < shiftDay(today, -1)) return null; // need last night
  const prior = dates.filter((d) => d < last2[0] && d >= shiftDay(last2[0], -28)).map((d) => history[d]);
  const base = (k: "rhr" | "hrv" | "br") => {
    const v = prior.map((n) => n[k]).filter((x): x is number => typeof x === "number" && x > 0);
    return v.length >= 10 ? median(v) : null;
  };
  const bRhr = base("rhr");
  const bHrv = base("hrv");
  const bBr = base("br");
  if (bRhr == null) return null;
  const nights = last2.map((d) => history[d]);
  const rhrUp = nights.every((n) => n.rhr != null && n.rhr - bRhr >= 3);
  const hrvDown = bHrv != null && nights.every((n) => n.hrv != null && (n.hrv - bHrv) / bHrv <= -0.12);
  const brUp = bBr != null && nights.every((n) => n.br != null && n.br - bBr >= 0.8);
  const avg = (k: "rhr" | "hrv" | "br") => {
    const v = nights.map((n) => n[k]).filter((x): x is number => typeof x === "number");
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const r = avg("rhr");
  const h = avg("hrv");
  const b = avg("br");
  return {
    flagged: rhrUp && (hrvDown || brUp),
    signals: {
      rhr: r != null ? r - bRhr : null,
      hrvPct: h != null && bHrv ? ((h - bHrv) / bHrv) * 100 : null,
      br: b != null && bBr != null ? b - bBr : null,
    },
    nights: last2,
  };
}

// ── Today's suggestion ──────────────────────────────────────────────────

export type Advice = "hard" | "steady" | "easy" | "rest";

export interface AdviceResult {
  advice: Advice;
  reasons: ("illness" | "hrvLow" | "hrvHigh" | "hrvNormal" | "formFresh" | "formTired" | "formVeryTired" | "formOk")[];
  hrvPct: number | null;
  zone: FormZone;
}

/** Last night's HRV against your normal (median of the previous 28 nights). */
export function lastNightHrvPct(history: NightHistory, today = todayLocal()): number | null {
  const dates = Object.keys(history).filter((d) => d <= today && history[d].hrv).sort();
  const last = dates[dates.length - 1];
  if (!last || last < shiftDay(today, -1)) return null;
  const prior = dates.filter((d) => d < last && d >= shiftDay(last, -28)).map((d) => history[d].hrv!);
  if (prior.length < 7) return null;
  const b = median(prior);
  return ((history[last].hrv! - b) / b) * 100;
}

export function todaysAdvice(form: FormDay[], history: NightHistory, illness: IllnessCheck | null): AdviceResult {
  const today = form[form.length - 1];
  const zone = formZone(today, form.length);
  const hrvPct = lastNightHrvPct(history);
  const reasons: AdviceResult["reasons"] = [];
  if (illness?.flagged) return { advice: "rest", reasons: ["illness"], hrvPct, zone };

  let score = 0; // + ready, − needs recovery
  if (hrvPct != null) {
    if (hrvPct <= -12) { score -= 2; reasons.push("hrvLow"); }
    else if (hrvPct >= 5) { score += 1; reasons.push("hrvHigh"); }
    else reasons.push("hrvNormal");
  }
  if (zone === "overreaching") { score -= 2; reasons.push("formVeryTired"); }
  else if (zone === "productive") reasons.push("formTired"); // normal while building: not a reason to back off on its own
  else if (zone === "fresh") { score += 1; reasons.push("formFresh"); }
  else if (zone === "neutral") reasons.push("formOk");

  const advice: Advice = score <= -4 ? "rest" : score <= -2 ? "easy" : score >= 1 ? "hard" : "steady";
  return { advice, reasons, hrvPct, zone };
}
