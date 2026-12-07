"use client";

import { useCallback, useEffect, useState } from "react";
import type { ImportedSession } from "@/lib/polar-export";

/** Sessions you've imported from your Polar data export. */
export function useImported(isDemo: boolean, enabled: boolean) {
  const [sessions, setSessions] = useState<ImportedSession[]>([]);
  const refresh = useCallback(async () => {
    if (!enabled || isDemo) return;
    const r = await fetch("/api/import").catch(() => null);
    if (r?.ok) setSessions(((await r.json()) as { sessions: ImportedSession[] }).sessions);
  }, [enabled, isDemo]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { sessions, refresh };
}
