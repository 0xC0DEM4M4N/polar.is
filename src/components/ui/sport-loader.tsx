"use client";

import { useEffect, useState } from "react";

/**
 * Line-icon loader: a heartbeat, a route and a stopwatch, each drawn
 * stroke by stroke and then wiped away, in turn. Every path uses
 * pathLength="1" so one set of dash keyframes in globals.css drives them all.
 * Reduced motion: the first icon, fully drawn, with a gentle fade.
 */
const ICONS = [Pulse, Route, Stopwatch] as const;
const CYCLE_MS = 2400; // keep in step with --loader-cycle in globals.css

export function SportLoader({ size = 64 }: { size?: number }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % ICONS.length), CYCLE_MS);
    return () => window.clearInterval(id);
  }, []);

  const Icon = ICONS[i];
  return (
    <svg
      key={i}
      className="line-loader"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--accent-text)"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <Icon />
    </svg>
  );
}

function Pulse() {
  return (
    <g>
      <path className="ll-track" d="M2 12h20" />
      <path className="ll-draw" pathLength={1} d="M2 12h4.5l1.8-4.5 3.2 10 2.6-8 1.6 2.5H22" />
      <circle className="ll-pop" cx="22" cy="12" r="1.1" fill="var(--accent-text)" stroke="none" />
    </g>
  );
}

function Route() {
  return (
    <g>
      <circle className="ll-pop-early" cx="4.5" cy="18.5" r="1.6" />
      <path className="ll-draw" pathLength={1} d="M6 18.5c3 0 3.2-5.5 6-5.5s2.6 3.5 5 3.5 2.6-5 2.6-8" />
      <path className="ll-pop" d="M19.6 8.5V3.2l3 1.6-3 1.6" />
    </g>
  );
}

function Stopwatch() {
  return (
    <g>
      <path className="ll-track" d="M10 2h4M12 2v2.5M18.5 6.5l1.3-1.3" />
      <circle className="ll-draw ll-ring" pathLength={1} cx="12" cy="13.5" r="8" />
      <g className="ll-hand">
        <path d="M12 13.5V8.5" />
      </g>
      <circle cx="12" cy="13.5" r="0.9" fill="var(--accent-text)" stroke="none" />
    </g>
  );
}
