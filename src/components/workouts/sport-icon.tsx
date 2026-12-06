import { Activity, Bike, Dumbbell, Footprints, Mountain, Waves, type LucideIcon } from "lucide-react";
import { METRIC_COLORS } from "@/lib/metric-colors";
import type { SportFamily } from "@/lib/workouts";

const ICONS: Record<SportFamily, LucideIcon> = {
  run: Footprints,
  ride: Bike,
  swim: Waves,
  walk: Mountain,
  strength: Dumbbell,
  other: Activity,
};

/** Workouts belong to the activity metric, so they share its orange. */
export function SportIcon({ family, size = 44 }: { family: SportFamily; size?: number }) {
  const Icon = ICONS[family];
  return (
    <span
      aria-hidden="true"
      className="shrink-0 flex items-center justify-center text-white"
      style={{ width: size, height: size, borderRadius: size * 0.32, background: METRIC_COLORS.activity }}
    >
      <Icon size={Math.round(size * 0.45)} strokeWidth={2.2} />
    </span>
  );
}
