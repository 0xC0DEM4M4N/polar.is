"use client";

import {
  Bike,
  Dumbbell,
  Flame,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Mountain,
  PersonStanding,
  Sparkles,
  Sun,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { UserProfile } from "@/types/profile";

/** Original line-icon avatars, drawn on your two profile colours. */
export const AVATAR_PRESETS: Record<string, LucideIcon> = {
  run: Footprints,
  ride: Bike,
  swim: Waves,
  hike: Mountain,
  strength: Dumbbell,
  yoga: PersonStanding,
  heart: Heart,
  flame: Flame,
  bolt: Zap,
  sun: Sun,
  moon: Moon,
  leaf: Leaf,
  spark: Sparkles,
};

export function Avatar({ profile, size = 32, preview }: { profile: Partial<UserProfile> | null; size?: number; preview?: string | null }) {
  const name = profile?.name || "Polar User";
  const from = profile?.colorFrom || "#C6F432";
  const to = profile?.colorTo || "#1D9E75";
  const a = profile?.avatar || "initial";
  const style = { width: size, height: size, background: `linear-gradient(135deg, ${from}, ${to})` };

  if (preview || (a === "photo" && profile?.photoVersion)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- a private, per-user image from our own API
      <img
        src={preview || `/api/auth/avatar?v=${profile!.photoVersion}`}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  const Icon = a.startsWith("preset:") ? AVATAR_PRESETS[a.slice(7)] : undefined;
  return (
    <span aria-hidden="true" className="rounded-full flex items-center justify-center shrink-0 font-display" style={{ ...style, color: "#16202a", fontSize: size * 0.42 }}>
      {Icon ? <Icon size={Math.round(size * 0.52)} strokeWidth={2.1} /> : a !== "initial" && a !== "🧑" && !a.startsWith("preset:") && a !== "photo" ? a : name.charAt(0).toUpperCase()}
    </span>
  );
}
