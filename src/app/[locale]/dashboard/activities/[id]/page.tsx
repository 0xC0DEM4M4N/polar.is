import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ActivityDetail } from "@/components/workouts/activity-detail";

type Params = Promise<{ locale: string; id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "activities.detail" });
  return { title: t("metaTitle"), robots: { index: false } };
}

export default async function ActivityPage({ params }: { params: Params }) {
  const { id } = await params;
  return <ActivityDetail id={decodeURIComponent(id)} />;
}
