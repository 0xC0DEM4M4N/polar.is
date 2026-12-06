"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { getSection, type SectionId } from "@/components/dashboard/nav-config";
import { PeriodToolbar } from "@/components/dashboard/period-toolbar";
import { SECTION_HEADINGS, SectionBody } from "@/components/dashboard/section-views";

/** Page heading + (optional) period toolbar + the section's content. */
export function SectionPage({ id }: { id: SectionId }) {
  const section = getSection(id);
  const t = useTranslations("dashboard");
  const { refresh, isDemo } = useDashboard();
  const refreshOnEnter = "refreshOnEnter" in section && section.refreshOnEnter;

  // "Today" views show today's numbers specifically, which can be stale if
  // the dashboard loaded before the initial fetch resolved, so refetch
  // whenever one is opened, not just once.
  useEffect(() => {
    if (refreshOnEnter && !isDemo) refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const CustomHeading = SECTION_HEADINGS[id];

  return (
    <>
      {CustomHeading ? (
        <CustomHeading />
      ) : (
        <div className="mb-6">
          <p className="eyebrow mb-1.5" style={{ color: "var(--text-muted)" }}>{t(`nav.groups.${section.group}`)}</p>
          <h1 className="font-display text-[34px] sm:text-[44px]" style={{ color: "var(--text)" }}>
            {t(`sections.${id}.label`)}
          </h1>
          <p className="mt-2 text-sm max-w-[60ch]" style={{ color: "var(--text-dim)" }}>
            {t(`sections.${id}.description`)}
          </p>
        </div>
      )}
      {section.usesPeriod && <PeriodToolbar />}
      <SectionBody id={id} />
    </>
  );
}
