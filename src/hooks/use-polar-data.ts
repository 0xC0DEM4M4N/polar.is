"use client";

import { useState, useEffect, useCallback } from "react";
import type {
  SleepData,
  RechargeData,
  ActivityData,
  ActivitySamplesData,
  HeartRateData,
  ExerciseData,
  CardioLoadData,
} from "@/types/polar";

interface PolarDataState {
  sleep: SleepData | null;
  recharge: RechargeData | null;
  activity: ActivityData | null;
  activitySamples: ActivitySamplesData | null;
  heartRate: HeartRateData | null;
  exercises: ExerciseData[] | null;
  cardioLoad: CardioLoadData | null;
  loading: boolean;
  error: string | null;
}

export function usePolarData(enabled: boolean) {
  const [data, setData] = useState<PolarDataState>({
    sleep: null,
    recharge: null,
    activity: null,
    activitySamples: null,
    heartRate: null,
    exercises: null,
    cardioLoad: null,
    loading: false,
    error: null,
  });

  const fetchAll = useCallback(async () => {
    if (!enabled) return;
    // No spinner currently reads `loading` mid-fetch, so setting it here
    // would only cost an extra render with the same sleep/recharge/etc.
    // array references but brand-new inline dataset/array literals passed
    // to the charts — enough of a reference change to make each chart's
    // data-update effect fire and animate once for nothing, then again for
    // the real data once it lands. Skip straight to the real update.
    try {
      const results = await Promise.allSettled([
        fetch("/api/proxy/sleep").then((r) => r.json()),
        fetch("/api/proxy/nightly-recharge").then((r) => r.json()),
        fetch("/api/proxy/activity").then((r) => r.json()),
        fetch("/api/proxy/activity-samples").then((r) => r.json()),
        fetch("/api/proxy/heart-rate").then((r) => r.json()),
        fetch("/api/proxy/exercises").then((r) => r.json()),
        fetch("/api/proxy/cardio-load").then((r) => r.json()),
      ]);

      setData({
        sleep: results[0].status === "fulfilled" ? (results[0].value as SleepData) : null,
        recharge: results[1].status === "fulfilled" ? (results[1].value as RechargeData) : null,
        activity: results[2].status === "fulfilled" ? (results[2].value as ActivityData) : null,
        activitySamples:
          results[3].status === "fulfilled" ? (results[3].value as ActivitySamplesData) : null,
        heartRate: results[4].status === "fulfilled" ? (results[4].value as HeartRateData) : null,
        exercises:
          results[5].status === "fulfilled" && Array.isArray(results[5].value)
            ? (results[5].value as ExerciseData[])
            : null,
        cardioLoad:
          results[6].status === "fulfilled" && Array.isArray(results[6].value)
            ? (results[6].value as CardioLoadData)
            : null,
        loading: false,
        error: null,
      });
    } catch (e) {
      setData((d) => ({
        ...d,
        loading: false,
        error: e instanceof Error ? e.message : "Failed to fetch data",
      }));
    }
  }, [enabled]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { ...data, refresh: fetchAll };
}
