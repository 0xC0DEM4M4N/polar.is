import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SectionPage } from "@/components/dashboard/section-page";

// A static folder (it holds the [id] detail route) takes this URL over
// [section], so the list page is declared here explicitly.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "dashboard.sections.activities" });
  return { title: t("label"), description: t("description"), robots: { index: false } };
}

export default function ActivitiesPage() {
  return <SectionPage id="activities" />;
}
