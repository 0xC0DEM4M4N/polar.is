import type { Fact } from "@/lib/workout-analysis";

/**
 * English sentences for the AI prompt, one per fact. The page itself words
 * facts through the translation files; this is only what the model reads.
 */
export function factToEnglish(f: Fact, sport: string): string {
  const s = sport.toLowerCase();
  switch (f.key) {
    case "further": return `${f.pct}% further than a typical ${s}.`;
    case "shorter": return `${f.pct}% shorter than a typical ${s}.`;
    case "longer": return `${f.pct}% longer in time than a typical ${s}.`;
    case "briefer": return `${f.pct}% shorter in time than a typical ${s}.`;
    case "quicker": return `Pace ${f.secPerUnit} seconds per ${f.unit === "km" ? "km" : "100 m"} quicker than typical.`;
    case "slower": return `Pace ${f.secPerUnit} seconds per ${f.unit === "km" ? "km" : "100 m"} slower than typical.`;
    case "fasterSpeed": return `Average speed ${f.pct}% higher than typical.`;
    case "slowerSpeed": return `Average speed ${f.pct}% lower than typical.`;
    case "hrLower": return `Average heart rate ${f.bpm} bpm lower than typical.`;
    case "hrHigher": return `Average heart rate ${f.bpm} bpm higher than typical.`;
    case "efficient": return `${f.pct}% more speed per heartbeat than typical (better aerobic efficiency).`;
    case "lessEfficient": return `${f.pct}% less speed per heartbeat than typical.`;
    case "harder": return `Training load ${f.pct}% higher than typical.`;
    case "easier": return `Training load ${f.pct}% lower than typical.`;
    case "longestIn": return `Longest ${s} in the last ${f.days} days.`;
    case "fastestIn": return `Fastest ${s} in the last ${f.days} days.`;
    case "negativeSplit": return `Negative split: second half ${f.pct}% faster than the first.`;
    case "fadedLate": return `Second half ${f.pct}% slower than the first.`;
    case "drift": return `Heart rate drifted ${f.pct}% relative to speed from the first half to the second (under 5% suggests good endurance for this effort).`;
    case "zoneMix": return `Most time in heart-rate zone ${f.zone} (${f.pct}%); ${f.easyPct}% in the easy zones 1-2.`;
  }
}

export interface InsightRequest {
  locale: string;
  sport: string;
  peerCount: number;
  facts: Fact[];
}
