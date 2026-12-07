import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CompareActivities } from "@/components/workouts/compare-activities";

type Params = Promise<{ locale: string; id: string }>;
type Search = Promise<{ with?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "compare" });
  return { title: t("metaTitle"), robots: { index: false } };
}

export default async function ComparePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { id } = await params;
  const { with: other } = await searchParams;
  return <CompareActivities id={decodeURIComponent(id)} otherId={other ? decodeURIComponent(other) : null} />;
}
