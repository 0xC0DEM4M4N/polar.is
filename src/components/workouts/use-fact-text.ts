"use client";

import { useTranslations } from "next-intl";
import type { Fact } from "@/lib/workout-analysis";

/** Words one fact through the translation files: "8 s/km quicker than usual". */
export function useFactText() {
  const t = useTranslations("activities.facts");
  return (f: Fact, sport: string) => {
    const { key, tone: _tone, ...values } = f as Fact & Record<string, unknown>;
    void _tone;
    return t(key, { ...(values as Record<string, string | number>), sport: sport.toLowerCase() });
  };
}
