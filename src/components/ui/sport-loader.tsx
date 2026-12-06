"use client";

import { useEffect, useState } from "react";

const SPORTS = ["runner", "cyclist", "swimmer", "hiker"] as const;
type Sport = (typeof SPORTS)[number];

// Randomised only after mount, not during the initial render — picking with
// Math.random() during render would make the server-rendered sport and the
// client's first render disagree, which React flags as a hydration mismatch.
// Defaulting to "runner" for that first paint keeps server and client in
// sync, then the effect swaps in a random pick once we're client-side only.
export function SportLoader({ size = 64 }: { size?: number }) {
  const [sport, setSport] = useState<Sport>("runner");

  useEffect(() => {
    setSport(SPORTS[Math.floor(Math.random() * SPORTS.length)]);
  }, []);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="var(--accent-text)"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {sport === "runner" && <Runner />}
      {sport === "cyclist" && <Cyclist />}
      {sport === "swimmer" && <Swimmer />}
      {sport === "hiker" && <Hiker />}
    </svg>
  );
}

function Runner() {
  return (
    <g>
      <circle cx="38" cy="12" r="5" fill="var(--accent-text)" stroke="none" />
      <g className="sport-loader-torso">
        <path d="M38 17 L30 32" />
        <g className="sport-loader-arm-back" style={{ transformOrigin: "34px 20px" }}>
          <path d="M34 20 L24 24 L20 18" />
        </g>
        <g className="sport-loader-arm-front" style={{ transformOrigin: "35px 22px" }}>
          <path d="M35 22 L42 28 L40 36" />
        </g>
        <g className="sport-loader-leg-back" style={{ transformOrigin: "30px 32px" }}>
          <path d="M30 32 L22 38 L24 48" />
        </g>
        <g className="sport-loader-leg-front" style={{ transformOrigin: "30px 32px" }}>
          <path d="M30 32 L38 40 L34 50" />
        </g>
      </g>
      <line x1="10" y1="54" x2="54" y2="54" opacity="0.15" />
    </g>
  );
}

function Cyclist() {
  return (
    <g>
      <g className="sport-loader-wheel" style={{ transformOrigin: "18px 46px" }}>
        <circle cx="18" cy="46" r="9" />
        <path d="M18 46 L18 39 M18 46 L23 51 M18 46 L13 51" opacity="0.5" />
      </g>
      <g className="sport-loader-wheel" style={{ transformOrigin: "46px 46px" }}>
        <circle cx="46" cy="46" r="9" />
        <path d="M46 46 L46 39 M46 46 L51 51 M46 46 L41 51" opacity="0.5" />
      </g>
      <path d="M18 46 L30 32 L46 46" />
      <path d="M30 32 L34 20" />
      <path d="M34 20 L40 20" />
      <circle cx="34" cy="14" r="5" fill="var(--accent-text)" stroke="none" />
      <path d="M30 32 L22 46" className="sport-loader-pedal" style={{ transformOrigin: "30px 32px" }} />
    </g>
  );
}

function Swimmer() {
  return (
    <g>
      <circle cx="14" cy="30" r="5" fill="var(--accent-text)" stroke="none" />
      <path d="M19 31 L38 31" />
      <g className="sport-loader-arm-front" style={{ transformOrigin: "26px 31px" }}>
        <path d="M26 31 L32 20 L40 18" />
      </g>
      <g className="sport-loader-arm-back" style={{ transformOrigin: "32px 31px" }}>
        <path d="M32 31 L36 42 L32 48" />
      </g>
      <g className="sport-loader-leg-front" style={{ transformOrigin: "38px 31px" }}>
        <path d="M38 31 L48 27" />
      </g>
      <g className="sport-loader-leg-back" style={{ transformOrigin: "38px 31px" }}>
        <path d="M38 31 L48 35" />
      </g>
      <path d="M6 40 Q14 36 22 40 T38 40 T54 40" opacity="0.3" />
    </g>
  );
}

function Hiker() {
  return (
    <g>
      <circle cx="30" cy="12" r="5" fill="var(--accent-text)" stroke="none" />
      <path d="M30 17 L28 32" />
      <path d="M25 20 L34 24" opacity="0.5" />
      <g className="sport-loader-arm-back" style={{ transformOrigin: "28px 20px" }}>
        <path d="M28 20 L20 26" />
      </g>
      <g className="sport-loader-arm-front" style={{ transformOrigin: "29px 22px" }}>
        <path d="M29 22 L38 26 L40 34" />
      </g>
      <g className="sport-loader-leg-back" style={{ transformOrigin: "28px 32px" }}>
        <path d="M28 32 L20 40 L22 50" />
      </g>
      <g className="sport-loader-leg-front" style={{ transformOrigin: "28px 32px" }}>
        <path d="M28 32 L34 42 L30 50" />
      </g>
      <path d="M14 54 Q32 44 50 54" opacity="0.2" />
    </g>
  );
}
