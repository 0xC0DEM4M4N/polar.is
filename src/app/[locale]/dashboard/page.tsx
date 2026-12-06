import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SectionPage } from "@/components/dashboard/section-page";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "dashboard.sections.overview" });
  return { title: t("label"), description: t("description"), robots: { index: false } };
}

// Old /dashboard?tab=<id> links are redirected in src/middleware.ts.
export default function DashboardPage() {
  return <SectionPage id="overview" />;
}
