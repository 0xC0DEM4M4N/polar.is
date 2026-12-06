"use client";

import type { ReactNode } from "react";
import { useRouter } from "@/lib/i18n/navigation";
import { useDashboard } from "@/components/dashboard/dashboard-context";
import { getSection, sectionHref, type SectionId } from "@/components/dashboard/nav-config";
import { OverviewTab, OverviewHeading } from "@/components/dashboard/overview-tab";
import { TodayTab } from "@/components/dashboard/today-tab";
import { HeartRateTab } from "@/components/dashboard/heart-rate-tab";
import { SleepTab } from "@/components/dashboard/sleep-tab";
import { ActivityTab } from "@/components/dashboard/activity-tab";
import { RecoveryTab } from "@/components/dashboard/recovery-tab";
import { InsightsTab } from "@/components/dashboard/insights-tab";
import { CompareTab } from "@/components/dashboard/compare-tab";
import { BodyTab } from "@/components/dashboard/body-tab";
import { SettingsSection } from "@/components/dashboard/settings-panel";
import { ActivitiesList } from "@/components/workouts/activities-list";
import { FitnessPage } from "@/components/analysis/fitness-page";
import { HrvPage } from "@/components/analysis/hrv-page";
import { RelaxPage } from "@/components/relax/relax-page";
import { RecordsPage } from "@/components/analysis/records-page";
import { RecapPage } from "@/components/analysis/recap-page";

type Ctx = ReturnType<typeof useDashboard> & { goTo: (id: SectionId) => void };

/**
 * What each nav entry renders. `Record<SectionId, …>` means TypeScript
 * fails the build if a section in nav-config.ts has no view here.
 */
const SECTION_VIEWS: Record<SectionId, (ctx: Ctx) => ReactNode> = {
  overview: (c) => (
    <OverviewTab
      sleep={c.sleep}
      recharge={c.recharge}
      activity={c.activity}
      cardioLoad={c.cardioLoad}
      range={c.range}
      rangeEnd={c.rangeEnd}
      isDemo={c.isDemo}
      onNavigate={c.goTo}
    />
  ),
  today: (c) => (
    <TodayTab
      sleep={c.sleep}
      activity={c.activity}
      heartRate={c.heartRate}
      activitySamples={c.activitySamples}
      isDemo={c.isDemo}
    />
  ),
  activities: () => <ActivitiesList />,
  sleep: (c) => <SleepTab sleep={c.sleep} range={c.range} rangeEnd={c.rangeEnd} isDemo={c.isDemo} />,
  heartRate: (c) => <HeartRateTab heartRate={c.heartRate} isDemo={c.isDemo} range={c.range} />,
  recovery: (c) => <RecoveryTab recharge={c.recharge} range={c.range} rangeEnd={c.rangeEnd} isDemo={c.isDemo} />,
  activity: (c) => <ActivityTab activity={c.activity} range={c.range} rangeEnd={c.rangeEnd} isDemo={c.isDemo} />,
  body: (c) => <BodyTab isDemo={c.isDemo} />,
  insights: (c) => (
    <InsightsTab
      sleep={c.sleep}
      recharge={c.recharge}
      activity={c.activity}
      cardioLoad={c.cardioLoad}
      range={c.range}
      rangeEnd={c.rangeEnd}
      isDemo={c.isDemo}
    />
  ),
  trends: (c) => (
    <CompareTab
      sleep={c.sleep}
      recharge={c.recharge}
      activity={c.activity}
      range={c.range}
      rangeEnd={c.rangeEnd}
      isDemo={c.isDemo}
    />
  ),
  fitness: () => <FitnessPage />,
  hrv: () => <HrvPage />,
  relax: () => <RelaxPage />,
  records: () => <RecordsPage />,
  recap: () => <RecapPage />,
  settings: () => <SettingsSection />,
};

/** Sections that replace the standard title + description heading. */
export const SECTION_HEADINGS: Partial<Record<SectionId, () => ReactNode>> = {
  overview: () => <OverviewHeading />,
};

export function SectionBody({ id }: { id: SectionId }) {
  const dashboard = useDashboard();
  const router = useRouter();
  const goTo = (target: SectionId) => router.push(sectionHref(getSection(target)));
  return <>{SECTION_VIEWS[id]({ ...dashboard, goTo })}</>;
}
