"use client";

import { useEffect, useState } from "react";
import type { Fact } from "@/lib/workout-analysis";

type Insight = { status: "idle" | "loading" } | { status: "ai"; text: string } | { status: "fallback"; reason: string };

/** Asks /api/activity-insight to word the facts; falls back to the facts themselves. */
export function useActivityInsight(sport: string, facts: Fact[], peerCount: number, locale: string): Insight {
  const [state, setState] = useState<Insight>({ status: "idle" });
  const key = JSON.stringify({ sport, facts, peerCount, locale });

  useEffect(() => {
    if (!facts.length) {
      setState({ status: "fallback", reason: "not-enough-data" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    fetch("/api/activity-insight", { method: "POST", headers: { "Content-Type": "application/json" }, body: key })
      .then((r) => r.json() as Promise<{ text?: string; reason?: string }>)
      .then((d) => {
        if (cancelled) return;
        setState(d.text ? { status: "ai", text: d.text } : { status: "fallback", reason: d.reason ?? "error" });
      })
      .catch(() => !cancelled && setState({ status: "fallback", reason: "error" }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
