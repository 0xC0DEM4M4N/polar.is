"use client";

import { useTranslations } from "next-intl";
import { useDashboard } from "@/components/dashboard/dashboard-context";

/** Shown while recent sessions' detail is still being fetched from Polar in the background. */
export function SyncNote() {
  const t = useTranslations("records");
  const { summariesSyncing } = useDashboard();
  if (!summariesSyncing) return null;
  return (
    <p role="status" className="text-[13px] rounded-2xl px-4 py-3" style={{ background: "var(--surface-light)", color: "var(--text-dim)" }}>
      {t("syncing", { done: summariesSyncing.done, total: summariesSyncing.total })}
    </p>
  );
}
