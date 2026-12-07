import {
  Activity,
  BatteryCharging,
  Bed,
  CalendarRange,
  CalendarDays,
  CalendarCheck,
  FlaskConical,
  ChartLine,
  Footprints,
  HeartPulse,
  LayoutDashboard,
  Scale,
  Settings,
  TrendingUp,
  Wind,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { METRIC_COLORS } from "@/lib/metric-colors";

/**
 * The single source of truth for the dashboard's navigation.
 *
 * To add a section:
 *   1. Add an entry to SECTIONS below (pick its group, slug and icon; a
 *      metric section also takes its colour from METRIC_COLORS).
 *   2. Add `dashboard.sections.<id>.label` and `.description` to each file
 *      in src/messages/.
 *   3. Add its component to SECTION_VIEWS in section-views.tsx. TypeScript
 *      flags a missing entry there, so a section can't be half-registered.
 *
 * The sidebar, mobile drawer, page titles, routes (/dashboard/<slug>) and
 * the period toolbar all read from this list. Nothing else needs editing.
 *
 * This file is plain data (no "use client") so server components, such as
 * route metadata and slug validation, can read it too.
 */

export const NAV_GROUPS = ["summary", "metrics", "analysis", "account"] as const;
export type NavGroup = (typeof NAV_GROUPS)[number];

export interface SectionConfig {
  /** Stable id, also the translation key under dashboard.sections. */
  id: string;
  /** URL segment under /dashboard. Empty string = the dashboard index. */
  slug: string;
  group: NavGroup;
  icon: LucideIcon;
  /**
   * Metric sections only: the metric's colour (METRIC_COLORS) for its nav
   * squircle. Leave it out elsewhere, so colour in the nav always means a metric.
   */
  color?: string;
  /** Show the shared period picker (7d/14d/28d/custom) and export menu. */
  usesPeriod: boolean;
  /** Refetch Polar data whenever this section is opened (for "today" views). */
  refreshOnEnter?: boolean;
}

export const SECTIONS = [
  // Summary: "how am I doing right now?"
  { id: "overview", slug: "", group: "summary", icon: LayoutDashboard, usesPeriod: true },
  { id: "today", slug: "today", group: "summary", icon: CalendarDays, usesPeriod: false, refreshOnEnter: true },
  // Every Polar training session, each with its own page at /dashboard/activities/<id>
  { id: "activities", slug: "activities", group: "summary", icon: Activity, usesPeriod: false },

  // Metrics: one page per thing the watch measures
  { id: "sleep", slug: "sleep", group: "metrics", icon: Bed, color: METRIC_COLORS.sleep, usesPeriod: true },
  { id: "heartRate", slug: "heart-rate", group: "metrics", icon: HeartPulse, color: METRIC_COLORS.heartRate, usesPeriod: true },
  { id: "recovery", slug: "recovery", group: "metrics", icon: BatteryCharging, color: METRIC_COLORS.recovery, usesPeriod: true },
  { id: "activity", slug: "activity", group: "metrics", icon: Footprints, color: METRIC_COLORS.activity, usesPeriod: true },
  { id: "body", slug: "body", group: "metrics", icon: Scale, color: METRIC_COLORS.body, usesPeriod: false },
  { id: "relax", slug: "relaxation", group: "metrics", icon: Wind, color: METRIC_COLORS.mind, usesPeriod: false },

  // Analysis: cross-metric views
  { id: "trends", slug: "trends", group: "analysis", icon: ChartLine, usesPeriod: true },
  { id: "fitness", slug: "fitness", group: "analysis", icon: TrendingUp, usesPeriod: false },
  { id: "hrv", slug: "hrv", group: "analysis", icon: FlaskConical, usesPeriod: false },
  { id: "records", slug: "records", group: "analysis", icon: Trophy, usesPeriod: false },
  { id: "recap", slug: "recap", group: "analysis", icon: CalendarRange, usesPeriod: false },
  { id: "year", slug: "year", group: "analysis", icon: CalendarCheck, usesPeriod: false },

  // Account
  { id: "settings", slug: "settings", group: "account", icon: Settings, usesPeriod: false },
] as const satisfies readonly SectionConfig[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export type Section = (typeof SECTIONS)[number];

export function sectionHref(section: Pick<SectionConfig, "slug">) {
  return section.slug ? `/dashboard/${section.slug}` : "/dashboard";
}

export function getSection(id: SectionId): Section {
  return SECTIONS.find((s) => s.id === id)!;
}

/** True when `pathname` is this section's page or a page inside it (e.g. one activity). */
export function isSectionActive(section: Pick<SectionConfig, "slug">, pathname: string): boolean {
  const href = sectionHref(section);
  return pathname === href || (section.slug !== "" && pathname.startsWith(href + "/"));
}

export function findSectionBySlug(slug: string): Section | undefined {
  return SECTIONS.find((s) => s.slug === slug);
}

/** Old ?tab=<id> links (pre-sidebar) map onto the new routes. */
export function findSectionById(id: string | null): Section | undefined {
  return id ? SECTIONS.find((s) => s.id === id) : undefined;
}

export function sectionsByGroup() {
  return NAV_GROUPS.map((group) => ({
    group,
    sections: SECTIONS.filter((s) => s.group === group),
  })).filter((g) => g.sections.length > 0);
}
