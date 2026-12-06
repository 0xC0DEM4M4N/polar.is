"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { computeWeeklyStats, digestFallbackText } from "@/lib/digest";
import type { RechargeNight, SleepNight, ActivityDay } from "@/types/polar";

interface WeeklyDigestProps {
  days: string[];
  rechargeList: RechargeNight[];
  sleepList: SleepNight[];
  activityList: ActivityDay[];
}

/**
 * The week-in-short text: a plain-language summary computed from the
 * numbers, upgraded to an AI-worded version when /api/digest is available.
 */
export function useWeeklyDigest({ days, rechargeList, sleepList, activityList }: WeeklyDigestProps) {
  const stats = useMemo(
    () => computeWeeklyStats(days, rechargeList, sleepList, activityList),
    [days, rechargeList, sleepList, activityList]
  );

  const [text, setText] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // "no-binding" is expected in local dev (no Workers AI there) and isn't
  // worth alarming anyone about. "rate-limited"/"error" mean the binding
  // exists but the call itself failed — that's the case worth a visible
  // note, since it's the one a real deployed user could actually hit.
  const [degraded, setDegraded] = useState<"rate-limited" | "error" | null>(null);
  // Overview's data arrays are new references on most renders even when
  // their contents haven't changed, so effects keyed on them directly would
  // re-hit the AI endpoint constantly — key off the serialized stats
  // instead and only fetch again when the actual numbers move.
  const lastKeyRef = useRef<string>("");

  useEffect(() => {
    if (!stats.hasEnoughData) {
      setText(null);
      return;
    }
    const key = JSON.stringify(stats);
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;

    setText(digestFallbackText(stats));
    setDegraded(null);
    setLoading(true);
    let cancelled = false;

    fetch("/api/digest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: key,
    })
      .then((r) => r.json() as Promise<{ text?: string; source?: string; reason?: string }>)
      .then((data) => {
        if (cancelled) return;
        if (data.text) setText(data.text);
        if (data.source === "fallback" && (data.reason === "rate-limited" || data.reason === "error")) {
          setDegraded(data.reason);
        }
      })
      .catch(() => {
        /* keep the fallback text already showing */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [stats]);

  return { text, loading, degraded };
}

export function WeeklyDigest(props: WeeklyDigestProps) {
  const { text, loading, degraded } = useWeeklyDigest(props);
  if (!text) return null;

  return (
    <div className="rounded-xl p-5 mb-3.5" style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
      <div className="flex items-center gap-1.5 mb-2">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--accent-text)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        </svg>
        <span className="text-[10px] tracking-widest uppercase" style={{ color: "var(--text-muted)" }}>
          Your week in short
        </span>
        {loading && (
          <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>· updating…</span>
        )}
        {!loading && degraded && (
          <span
            className="text-[10px]"
            style={{ color: "var(--text-muted)" }}
            title={
              degraded === "rate-limited"
                ? "AI summaries are temporarily unavailable (usage limit reached) — showing a plain-text version instead."
                : "AI summaries are temporarily unavailable — showing a plain-text version instead."
            }
          >
            · quick summary (AI unavailable)
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed" style={{ color: "var(--text)" }}>{text}</p>
    </div>
  );
}
