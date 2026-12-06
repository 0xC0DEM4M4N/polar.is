import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SectionPage } from "@/components/dashboard/section-page";
import { findSectionBySlug } from "@/components/dashboard/nav-config";

type Params = Promise<{ locale: string; section: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, section: slug } = await params;
  const section = findSectionBySlug(slug);
  // Unknown slugs render the not-found page (marked noindex).
  if (!section || !section.slug) notFound();
  const t = await getTranslations({ locale, namespace: `dashboard.sections.${section.id}` });
  return { title: t("label"), description: t("description"), robots: { index: false } };
}

export default async function DashboardSectionPage({ params }: { params: Params }) {
  const { section: slug } = await params;
  const section = findSectionBySlug(slug);
  // The index (overview) lives at /dashboard, not /dashboard/<empty>.
  if (!section || !section.slug) notFound();
  return <SectionPage id={section.id} />;
}
