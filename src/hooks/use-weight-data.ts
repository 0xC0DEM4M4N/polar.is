"use client";

import { useState, useEffect, useCallback } from "react";
import type { WeightEntry } from "@/types/weight";

export function useWeightData(enabled: boolean, range: number) {
  const [entries, setEntries] = useState<WeightEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/auth/weight?range=${range}`);
      if (!res.ok) throw new Error("Failed to fetch weight entries");
      const data = (await res.json()) as { entries: WeightEntry[] };
      setEntries(data.entries || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch weight entries");
    } finally {
      setLoading(false);
    }
  }, [enabled, range]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addEntry = useCallback(async (weightKg: number, date?: string, note?: string) => {
    const res = await fetch("/api/auth/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weightKg, date, note }),
    });
    if (!res.ok) throw new Error("Failed to save weight entry");
    await refresh();
  }, [refresh]);

  const deleteEntry = useCallback(async (date: string) => {
    const res = await fetch(`/api/auth/weight?date=${date}`, { method: "DELETE" });
    if (!res.ok) throw new Error("Failed to delete weight entry");
    await refresh();
  }, [refresh]);

  return { entries, loading, error, refresh, addEntry, deleteEntry };
}
