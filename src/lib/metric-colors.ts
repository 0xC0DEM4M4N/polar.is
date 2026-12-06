// Plain module (no "use client") so server code and the middleware can
// read these as real values, not client references.

/**
 * Colour means a metric, everywhere: its nav icon, its charts, its cards.
 * Keep each metric on its own hue so a glance at a colour says what it is.
 */
export const METRIC_COLORS = {
  sleep: "#7C5CFF",
  heartRate: "#F43F5E",
  recovery: "#12B3A0",
  activity: "#FF7A1A",
  body: "#0EA5E9",
  mind: "#C026D3",
} as const;

/** The polar.is signature colour, for actions and highlights (never a metric). */
export const VOLT = "#C6F432";
