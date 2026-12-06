import { AppShell } from "@/components/dashboard/app-shell";

// Mounted once for every /dashboard/* route, so the sidebar, auth check and
// fetched Polar data persist while moving between sections.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
