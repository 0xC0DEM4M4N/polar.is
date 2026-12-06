"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { AuthProvider, useAuth } from "@/components/providers/auth-provider";
import { DashboardProvider } from "@/components/dashboard/dashboard-context";
import { DashboardHeader } from "@/components/dashboard/header";
import { SidebarNav } from "@/components/dashboard/sidebar-nav";
import { SetupPanel } from "@/components/dashboard/setup-panel";
import { SiteFooter } from "@/components/ui/site-footer";
import { SportLoader } from "@/components/ui/sport-loader";
import { usePathname } from "@/lib/i18n/navigation";


/**
 * Dashboard chrome, mounted once by app/[locale]/dashboard/layout.tsx and
 * kept across section navigations: header, grouped sidebar (a drawer below
 * the lg breakpoint), the shared data provider and the footer.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <DashboardProvider>
        <ShellContent>{children}</ShellContent>
      </DashboardProvider>
    </AuthProvider>
  );
}

function ShellContent({ children }: { children: ReactNode }) {
  const { isLoggedIn, isDemo, isLoading } = useAuth();
  const t = useTranslations("dashboard");
  const showDashboard = isLoggedIn || isDemo;
  const [navOpen, setNavOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div className="text-center" role="status">
          <SportLoader size={64} />
          <div className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>{t("checkingSession")}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main" className="skip-link">{t("nav.skip")}</a>
      <DashboardHeader onOpenNav={() => setNavOpen(true)} navOpen={navOpen} />
      {!showDashboard ? (
        <main id="main" className="flex-1 flex flex-col">
          <SetupPanel />
          <SiteFooter className="mt-auto max-w-[680px] w-full mx-auto px-6" />
        </main>
      ) : (
        <div className="flex-1 flex">
          <aside className="hidden lg:block w-[248px] shrink-0 sticky top-16 h-[calc(100vh-4rem)]">
            <SidebarNav />
          </aside>
          <NavDrawer open={navOpen} onClose={() => setNavOpen(false)} />
          <main id="main" tabIndex={-1} className="flex-1 min-w-0 flex flex-col outline-none">
            <div className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:pl-4 lg:pr-10 pt-7 fade-in">{children}</div>
            <SiteFooter className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:pl-4 lg:pr-10 mt-10 border-t" />
          </main>
        </div>
      )}
    </div>
  );
}

/**
 * Phone/tablet navigation. A native modal <dialog> gives focus trapping,
 * Escape-to-close and an inert page behind it without extra code.
 */
function NavDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations("dashboard");
  const pathname = usePathname();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Close once a link has taken us somewhere else.
  useEffect(() => {
    onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  return (
    <dialog
      ref={ref}
      id="dashboard-nav-drawer"
      aria-label={t("nav.label")}
      className="nav-drawer lg:hidden"
      onClose={onClose}
      onClick={(e) => {
        // A click on the backdrop lands on the <dialog> element itself.
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 shrink-0 items-center justify-between pl-5 pr-2" style={{ borderBottom: "1px solid var(--border)" }}>
          <span className="text-[11px] tracking-widest uppercase" style={{ color: "var(--text-muted)" }}>{t("nav.menu")}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("nav.close")}
            className="press flex h-11 w-11 items-center justify-center rounded-lg bg-transparent cursor-pointer"
            style={{ color: "var(--text)" }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 min-h-0">
          <SidebarNav onNavigate={onClose} />
        </div>
      </div>
    </dialog>
  );
}
