import { applyRoutePrivacy } from "@/lib/route-privacy";

/**
 * Demo training sessions, in the shape GET /v3/exercises returns (hashed
 * ids, underscored keys, ISO durations), so demo mode runs through the same
 * normaliser and analysis as real data.
 *
 * Seeded, not random: detail pages are looked up by id, so the same id must
 * always produce the same session and the same samples.
 */

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function hash(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function iso(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return `PT${h ? `${h}H` : ""}${m}M${s}S`;
}

interface Plan {
  sport: string;
  detailed: string;
  minKm: number;
  maxKm: number;
  /** min/km for run/walk, km/h for rides, min/100 m for swims, minutes for strength */
  pace: [number, number];
  hr: [number, number];
}

const PLANS: Record<string, Plan> = {
  easy: { sport: "RUNNING", detailed: "RUNNING", minKm: 5, maxKm: 8, pace: [5.6, 6.1], hr: [138, 148] },
  tempo: { sport: "RUNNING", detailed: "RUNNING", minKm: 7, maxKm: 10, pace: [4.7, 5.1], hr: [156, 166] },
  long: { sport: "RUNNING", detailed: "RUNNING", minKm: 14, maxKm: 21, pace: [5.7, 6.2], hr: [142, 152] },
  trail: { sport: "RUNNING", detailed: "TRAIL_RUNNING", minKm: 8, maxKm: 13, pace: [6.6, 7.4], hr: [145, 158] },
  ride: { sport: "CYCLING", detailed: "ROAD_BIKING", minKm: 30, maxKm: 70, pace: [24, 30], hr: [128, 145] },
  swim: { sport: "SWIMMING", detailed: "POOL_SWIMMING", minKm: 1.2, maxKm: 2.4, pace: [2.0, 2.4], hr: [130, 145] },
  strength: { sport: "STRENGTH_TRAINING", detailed: "STRENGTH_TRAINING", minKm: 0, maxKm: 0, pace: [40, 60], hr: [110, 125] },
  walk: { sport: "WALKING", detailed: "WALKING", minKm: 4, maxKm: 7, pace: [10, 11.5], hr: [98, 110] },
};

// A plausible week: easy, strength, tempo, easy/swim, ride, long, rest.
const WEEK = ["easy", "strength", "tempo", "swim", "walk", "ride", "long"];

export function generateDemoWorkoutsRaw(days = 75): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const date = d.toISOString().split("T")[0];
    const r = rng(hash(date));
    if (r() < 0.22) continue; // rest days
    let kind = WEEK[d.getDay()];
    if (kind === "easy" && r() < 0.25) kind = "trail";
    const p = PLANS[kind];
    // A slow fitness trend so "quicker than usual" shows up on recent runs.
    const fitness = 1 - ((days - i) / days) * 0.05;
    const km = p.minKm + r() * (p.maxKm - p.minKm);
    const paceV = (p.pace[0] + r() * (p.pace[1] - p.pace[0])) * (kind === "ride" ? 2 - fitness : fitness);
    let durationSec: number;
    if (kind === "strength") durationSec = paceV * 60;
    else if (kind === "ride") durationSec = (km / paceV) * 3600;
    else if (kind === "swim") durationSec = paceV * 60 * km * 10;
    else durationSec = paceV * 60 * km;
    const hrAvg = Math.round(p.hr[0] + r() * (p.hr[1] - p.hr[0]) - (1 - fitness) * 40);
    const hour = kind === "long" ? 8 : kind === "ride" ? 9 : 7 + Math.floor(r() * 11);
    out.push({
      id: `D${hash(date + kind).toString(36).toUpperCase()}`,
      upload_time: `${date}T${String(hour + 2).padStart(2, "0")}:00:00.000Z`,
      device: "Polar Pacer Pro",
      start_time: `${date}T${String(hour).padStart(2, "0")}:${String(Math.floor(r() * 50)).padStart(2, "0")}:00`,
      start_time_utc_offset: 0,
      duration: iso(durationSec),
      calories: Math.round(durationSec / 60 * (kind === "strength" ? 7 : kind === "walk" ? 5 : 11)),
      distance: kind === "strength" ? undefined : Math.round(km * 1000),
      heart_rate: { average: hrAvg, maximum: Math.round(hrAvg + 14 + r() * 14) },
      training_load: Math.round((durationSec / 60) * ((hrAvg - 90) / 40) * 10) / 10,
      sport: p.sport,
      detailed_sport_info: p.detailed,
      has_route: kind !== "strength" && kind !== "swim",
      ...(kind === "long" || kind === "tempo" || kind === "easy" ? { "running-index": Math.round(48 + (fitness - 0.95) * 60 + r() * 3) } : {}),
    });
  }
  return out.reverse();
}

/** Full detail (samples, zones, route) for one demo session, in Polar's raw shape. */
export function generateDemoWorkoutDetailRaw(id: string): Record<string, unknown> | null {
  const summary = generateDemoWorkoutsRaw().find((w) => w.id === id);
  if (!summary) return null;
  const r = rng(hash(id));
  const durationSec = (() => {
    const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(String(summary.duration))!;
    return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
  })();
  const distance = Number(summary.distance ?? 0);
  const hrAvg = (summary.heart_rate as { average: number }).average;
  const rate = 5;
  const n = Math.max(2, Math.floor(durationSec / rate));
  const avgSpeed = distance ? distance / 1000 / (durationSec / 3600) : 0;

  const hr: number[] = [];
  const speed: number[] = [];
  const alt: number[] = [];
  const dist: number[] = [];
  let d = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    // Warm up over the first 8%, a little cardiac drift after, and a slight
    // negative split so the analysis has something real to say.
    const warm = Math.min(1, t / 0.08);
    hr.push(Math.round(hrAvg - 18 * (1 - warm) + (t - 0.5) * 6 + Math.sin(i / 9) * 3 + (r() - 0.5) * 4));
    const s = avgSpeed ? avgSpeed * (0.97 + t * 0.05 + Math.sin(i / 23) * 0.04 + (r() - 0.5) * 0.04) : 0;
    speed.push(Math.round(s * 10) / 10);
    alt.push(Math.round((24 + Math.sin(t * Math.PI * 3) * 14 + Math.sin(t * 17) * 3) * 10) / 10);
    d += (s * 1000 * rate) / 3600;
    dist.push(Math.round(d));
  }
  // Scale distance samples to match the summary exactly.
  const scale = distance && d ? distance / d : 1;
  for (let i = 0; i < dist.length; i++) dist[i] = Math.round(dist[i] * scale);

  const bounds = [0, 115, 134, 153, 172, 191, 210];
  const inZone = [0, 0, 0, 0, 0];
  hr.forEach((v) => {
    for (let z = 4; z >= 0; z--) if (v >= bounds[z + 1]) { inZone[z] += rate; return; }
  });

  const hasRoute = Boolean(summary.has_route);
  const route = hasRoute
    ? Array.from({ length: 160 }, (_, i) => {
        const a = (i / 159) * Math.PI * 2;
        const wobble = 1 + Math.sin(a * 5) * 0.08 + Math.sin(a * 2) * 0.12;
        const radius = Math.max(0.004, (distance / 1000) * 0.0011);
        return { latitude: 60.1699 + Math.sin(a) * radius * wobble, longitude: 24.9384 + Math.cos(a) * radius * 1.9 * wobble, time: `PT${Math.round((durationSec * i) / 159)}S`, satellites: 9, fix: 3 };
      })
    : [];

  const samples = [
    { "recording-rate": rate, "sample-type": "0", data: hr.join(",") },
    ...(avgSpeed
      ? [
          { "recording-rate": rate, "sample-type": "1", data: speed.join(",") },
          { "recording-rate": rate, "sample-type": "10", data: dist.join(",") },
        ]
      : []),
    ...(hasRoute ? [{ "recording-rate": rate, "sample-type": "3", data: alt.join(",") }] : []),
  ];

  return applyRoutePrivacy({
    ...summary,
    samples,
    heart_rate_zones: inZone.map((sec, z) => ({ index: z + 1, "lower-limit": bounds[z + 1], "upper-limit": bounds[z + 2] ?? 220, "in-zone": `PT${sec}S` })),
    route,
  });
}
