import { redirect } from "@/lib/i18n/navigation";

// Settings now lives inside the dashboard (Account → Settings).
export default async function SettingsRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect({ href: "/dashboard/settings", locale });
}
