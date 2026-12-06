"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { METRIC_COLORS } from "@/lib/metric-colors";
import { SAMPLE, fmtPace, usesPace, type WorkoutDetail } from "@/lib/workouts";

type Mode = "plain" | "speed" | "hr" | "elevation" | "gradient";
const STORAGE_KEY = "polar.routeColour";

// Sequential scale that gets lighter as it gets "hotter", so the order
// still reads without colour vision and in greyscale.
const STOPS = ["#4C2BD1", "#9B2CB8", "#D9436B", "#F58A2F", "#F5D33A"];

function lerpColor(t: number): string {
  const x = Math.min(1, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(x));
  const f = x - i;
  const a = STOPS[i].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  const b = STOPS[i + 1].match(/\w\w/g)!.map((h) => parseInt(h, 16));
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
}

function percentile(sorted: number[], p: number) {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];
}

/** One value per route point, taken from the samples at that point's time. */
function valuesAlongRoute(d: WorkoutDetail, mode: Mode): (number | null)[] | null {
  const series = (type: number) => d.samples.find((s) => s.type === type);
  const at = (s: { data: (number | null)[]; rate: number }, i: number) => {
    const p = d.route[i];
    // Route points carry their time; if they don't, assume they're evenly spread.
    const idx = p.t != null ? Math.round(p.t / s.rate) : Math.round((i / (d.route.length - 1)) * (s.data.length - 1));
    return s.data[Math.min(s.data.length - 1, Math.max(0, idx))] ?? null;
  };

  if (mode === "speed" || mode === "hr" || mode === "elevation") {
    const s = series(mode === "speed" ? SAMPLE.SPEED : mode === "hr" ? SAMPLE.HR : SAMPLE.ALTITUDE);
    if (!s) return null;
    return d.route.map((_, i) => at(s, i));
  }
  if (mode === "gradient") {
    const alt = series(SAMPLE.ALTITUDE);
    const dist = series(SAMPLE.DISTANCE);
    if (!alt || !dist) return null;
    // Rise over run across ~60 m either side, so GPS jitter doesn't read as cliffs.
    const altAt = d.route.map((_, i) => at(alt, i));
    const distAt = d.route.map((_, i) => at(dist, i));
    return d.route.map((_, i) => {
      let a = i;
      let b = i;
      while (a > 0 && (distAt[i] ?? 0) - (distAt[a] ?? 0) < 60) a--;
      while (b < d.route.length - 1 && (distAt[b] ?? 0) - (distAt[i] ?? 0) < 60) b++;
      const run = (distAt[b] ?? 0) - (distAt[a] ?? 0);
      const rise = (altAt[b] ?? 0) - (altAt[a] ?? 0);
      return run > 20 ? (rise / run) * 100 : null;
    });
  }
  return null;
}

export function RouteMap({ d }: { d: WorkoutDetail }) {
  const t = useTranslations("activities.detail");
  const pace = usesPace(d.family);
  const has = (type: number) => d.samples.some((s) => s.type === type);
  const modes: Mode[] = [
    "plain",
    ...(has(SAMPLE.SPEED) ? (["speed"] as Mode[]) : []),
    ...(has(SAMPLE.HR) ? (["hr"] as Mode[]) : []),
    ...(has(SAMPLE.ALTITUDE) ? (["elevation"] as Mode[]) : []),
    ...(has(SAMPLE.ALTITUDE) && has(SAMPLE.DISTANCE) ? (["gradient"] as Mode[]) : []),
  ];

  const [mode, setMode] = useState<Mode>("plain");
  // Remember the choice per viewer. Storage can be missing or blocked, so stay quiet if it is.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as Mode | null;
      if (saved && modes.includes(saved)) setMode(saved);
    } catch {
      /* no storage: keep the default */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const choose = (m: Mode) => {
    setMode(m);
    try {
      localStorage.setItem(STORAGE_KEY, m);
    } catch {
      /* ignore */
    }
  };

  // Web Mercator, the projection map tiles use, so the route lands exactly
  // on the streets. Picks the closest zoom that fits the whole route.
  const geo = useMemo(() => {
    const step = Math.max(1, Math.ceil(d.route.length / 600));
    const idx = d.route.map((_, i) => i).filter((i) => i % step === 0 || i === d.route.length - 1);
    const W = 640;
    const H = 400;
    const pad = 36;
    const world = (lat: number, lon: number, z: number) => {
      const n = 256 * 2 ** z;
      const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
      return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
    };
    const lats = idx.map((i) => d.route[i].lat);
    const lons = idx.map((i) => d.route[i].lon);
    // Fit at a fractional zoom, then fetch the next whole zoom level's tiles
    // and draw them slightly smaller: the route fills the frame and the
    // tiles stay sharp (never stretched up).
    const a0 = world(Math.max(...lats), Math.min(...lons), 0);
    const b0 = world(Math.min(...lats), Math.max(...lons), 0);
    const fit = Math.min((W - pad * 2) / Math.max(1e-9, b0.x - a0.x), (H - pad * 2) / Math.max(1e-9, b0.y - a0.y));
    const zf = Math.min(17, Math.log2(fit));
    const z = Math.max(2, Math.min(17, Math.ceil(zf)));
    const scale = 2 ** (zf - z); // 0.5 < scale <= 1
    const nw = world(Math.max(...lats), Math.min(...lons), z);
    const se = world(Math.min(...lats), Math.max(...lons), z);
    // Top-left of the view in (scaled) world pixels, centred on the route.
    const ox = ((nw.x + se.x) / 2) * scale - W / 2;
    const oy = ((nw.y + se.y) / 2) * scale - H / 2;
    const pts = idx.map((i) => {
      const p = world(d.route[i].lat, d.route[i].lon, z);
      return { x: p.x * scale - ox, y: p.y * scale - oy };
    });
    const T = 256 * scale;
    const tiles: { key: string; src: string; left: number; top: number; size: number }[] = [];
    const max = 2 ** z;
    for (let tx = Math.floor(ox / T); tx <= Math.floor((ox + W) / T); tx++) {
      for (let ty = Math.floor(oy / T); ty <= Math.floor((oy + H) / T); ty++) {
        if (ty < 0 || ty >= max) continue;
        const wx = ((tx % max) + max) % max;
        tiles.push({ key: `${z}/${tx}/${ty}`, src: `https://tile.openstreetmap.org/${z}/${wx}/${ty}.png`, left: tx * T - ox, top: ty * T - oy, size: T });
      }
    }
    return { W, H, idx, pts, tiles };
  }, [d.route]);

  const colouring = useMemo(() => {
    if (mode === "plain") return null;
    const all = valuesAlongRoute(d, mode);
    if (!all) return null;
    const vals = geo.idx.map((i) => all[i]);
    const clean = vals.filter((v): v is number => v != null && Number.isFinite(v) && (mode === "elevation" || mode === "gradient" || v > 0)).sort((a, b) => a - b);
    if (clean.length < 2) return null;
    // 5th-95th percentile, so one GPS glitch doesn't flatten the whole scale.
    let lo = percentile(clean, 0.05);
    let hi = percentile(clean, 0.95);
    if (mode === "gradient") {
      const m = Math.max(Math.abs(lo), Math.abs(hi), 2);
      lo = -m;
      hi = m;
    }
    if (hi - lo < 1e-6) hi = lo + 1;
    return { vals, lo, hi };
  }, [mode, d, geo.idx]);

  const { W, H, pts, tiles } = geo;
  const start = pts[0];
  const end = pts[pts.length - 1];
  // On a loop the finish sits on top of the start: show the start as a ring around it.
  const overlap = Math.hypot(start.x - end.x, start.y - end.y) < 10;

  const fmt = (v: number) => {
    if (mode === "speed") return pace && v > 0 ? `${fmtPace(3600 / v)} /km` : `${v.toFixed(1)} km/h`;
    if (mode === "hr") return `${Math.round(v)} bpm`;
    if (mode === "elevation") return `${Math.round(v)} m`;
    return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
  };
  const modeLabel = (m: Mode) => (m === "speed" ? (pace ? t("colour.pace") : t("colour.speed")) : t(`colour.${m}`));

  return (
    <section className="rounded-3xl p-5 sm:p-6" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-display text-[18px]" style={{ color: "var(--text)" }}>{t("route")}</h2>
          <p className="text-[13px] mt-0.5" style={{ color: "var(--text-muted)" }}>{t("routeSub")}</p>
        </div>
      </div>

      {modes.length > 1 && (
        <div role="group" aria-label={t("colour.label")} className="segmented flex-wrap mt-3" style={{ borderRadius: 18 }}>
          {modes.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => choose(m)}
              className={`pill min-h-[32px] px-3 rounded-full text-[12px] cursor-pointer ${mode === m ? "pill-active" : ""}`}
            >
              {modeLabel(m)}
            </button>
          ))}
        </div>
      )}

      {/* OpenStreetMap tiles under the route. Static (no pan or zoom), so a
          session costs a handful of tile requests, within OSM's usage policy
          for a personal app. */}
      <div className="osm-map relative mt-4 w-full overflow-hidden rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, background: "var(--surface-light)" }}>
        {tiles.map((tile) => (
          // eslint-disable-next-line @next/next/no-img-element -- third-party map tiles, positioned by hand
          <img
            key={tile.key}
            src={tile.src}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="osm-tile absolute select-none pointer-events-none"
            // +0.5 px overlap hides hairline seams between scaled tiles.
            style={{ left: `${(tile.left / W) * 100}%`, top: `${(tile.top / H) * 100}%`, width: `calc(${(tile.size / W) * 100}% + 0.5px)`, height: `calc(${(tile.size / H) * 100}% + 0.5px)` }}
          />
        ))}
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 w-full h-full" role="img" aria-label={colouring ? t("routeAriaColoured", { by: modeLabel(mode).toLowerCase() }) : t("routeAria")}>
          {/* Dark casing under the line keeps the light end of the scale visible on a light card. */}
          <polyline points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke="#16202a" strokeOpacity={0.55} strokeWidth="6.5" strokeLinejoin="round" strokeLinecap="round" />
          {colouring ? (
            pts.slice(1).map((p, j) => {
              const a = colouring.vals[j];
              const b = colouring.vals[j + 1];
              const v = a != null && b != null ? (a + b) / 2 : a ?? b;
              const tNorm = v == null ? 0 : (v - colouring.lo) / (colouring.hi - colouring.lo);
              return (
                <line key={j} x1={pts[j].x} y1={pts[j].y} x2={p.x} y2={p.y} stroke={v == null ? "#94A3B8" : lerpColor(tNorm)} strokeWidth="4" strokeLinecap="round" />
              );
            })
          ) : (
            <polyline points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={METRIC_COLORS.activity} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
          )}
          {overlap ? (
            <>
              <circle cx={start.x} cy={start.y} r="12" fill="none" stroke="#16202a" strokeWidth="6" /><circle cx={start.x} cy={start.y} r="12" fill="none" stroke="#c6f432" strokeWidth="3.5" />
              <circle cx={end.x} cy={end.y} r="6.5" fill="#16202a" stroke="#ffffff" strokeWidth="2.5" />
            </>
          ) : (
            <>
              <circle cx={start.x} cy={start.y} r="7" fill="#c6f432" stroke="#16202a" strokeWidth="2.5" />
              <circle cx={end.x} cy={end.y} r="7" fill="#16202a" stroke="#ffffff" strokeWidth="2.5" />
            </>
          )}
        </svg>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-0 right-0 px-1.5 py-0.5 text-[10px] rounded-tl-md no-underline"
          style={{ background: "rgba(255,255,255,0.85)", color: "#16202a" }}
        >
          © OpenStreetMap contributors<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>

      {colouring && (
        <div className="mt-3">
          <div aria-hidden="true" className="h-2.5 rounded-full" style={{ background: `linear-gradient(90deg, ${STOPS.join(",")})` }} />
          <p className="mt-1.5 flex justify-between text-[12px] font-semibold" style={{ color: "var(--text-dim)" }}>
            <span>
              <span className="sr-only">{t("colour.low")} </span>
              {fmt(colouring.lo)}
            </span>
            <span>
              <span className="sr-only">{t("colour.high")} </span>
              {fmt(colouring.hi)}
            </span>
          </p>
        </div>
      )}

      <p className="mt-2 text-[12px] flex flex-wrap gap-x-4 gap-y-1" style={{ color: "var(--text-muted)" }}>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: "#c6f432" }} />
          {t("start")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full" style={{ background: "#16202a", boxShadow: "0 0 0 1.5px #ffffff, 0 0 0 2.5px var(--border)" }} />
          {t("finish")}
        </span>
        {d.privacyTrimM && <span>{t("privacyNote", { m: d.privacyTrimM })}</span>}
      </p>
    </section>
  );
}
