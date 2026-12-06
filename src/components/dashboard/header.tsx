"use client";

import { useState, useRef, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, LogOut, Menu, Settings } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { Logo } from "@/components/ui/logo";
import { LocaleSwitcher, LOCALE_FLAGS, LOCALE_LABELS } from "@/components/ui/locale-switcher";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { routing } from "@/lib/i18n/routing";
import { Link, usePathname, useRouter } from "@/lib/i18n/navigation";
import { getSection, sectionHref } from "@/components/dashboard/nav-config";

interface DashboardHeaderProps {
  /** Shown below the sidebar breakpoint: opens the navigation drawer. */
  onOpenNav?: () => void;
  navOpen?: boolean;
}

export function DashboardHeader({ onOpenNav, navOpen }: DashboardHeaderProps) {
  const { isLoggedIn, isDemo, profile, logout } = useAuth();
  const t = useTranslations("dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  function switchLocale(newLocale: string) {
    router.replace(pathname, { locale: newLocale });
    closeMenu();
  }

  // Mirror the entrance with a matching exit instead of the menu just
  // vanishing: same path in, same path out (spatial consistency).
  function closeMenu(returnFocus = false) {
    setMenuClosing(true);
    window.setTimeout(() => {
      setMenuOpen(false);
      setMenuClosing(false);
      if (returnFocus) triggerRef.current?.focus();
    }, 120);
  }

  useEffect(() => {
    if (!menuOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) closeMenu();
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") closeMenu(true);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [menuOpen]);

  const showUser = isLoggedIn || isDemo;
  const name = profile?.name || "Polar User";
  const initial = name.charAt(0).toUpperCase();
  const colorFrom = profile?.colorFrom || "#C6F432";
  const colorTo = profile?.colorTo || "#C6F432";
  const itemClass = "menu-item flex w-full items-center gap-2 text-left px-4 min-h-[36px] text-xs cursor-pointer no-underline";

  return (
    <header className="glass sticky top-0 z-40 flex h-16 items-center justify-between gap-3 pl-1.5 pr-3 sm:pl-6 sm:pr-6" style={{ borderBottom: "1px solid var(--border)" }}>
      <div className="flex items-center gap-1.5">
        {onOpenNav && showUser && (
          <button
            type="button"
            onClick={onOpenNav}
            aria-label={t("nav.open")}
            aria-expanded={navOpen ?? false}
            aria-controls="dashboard-nav-drawer"
            className="press lg:hidden flex h-11 w-11 items-center justify-center rounded-lg bg-transparent cursor-pointer"
            style={{ color: "var(--text)" }}
          >
            <Menu size={20} aria-hidden="true" />
          </button>
        )}
        <Link href="/" className="flex items-center gap-2.5 no-underline">
          <Logo />
          <span className="font-display text-xl font-bold tracking-tight" style={{ color: "var(--text)" }}>
            polar<span className="text-mint">.</span>
            <span style={{ opacity: 0.45 }}>is</span>
          </span>
        </Link>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="hidden sm:block">
          <LocaleSwitcher />
        </div>
        <ThemeToggle />
        {showUser && (
          <div className="last-sync hidden md:flex items-center" role="status">
            <span className="sync-dot" aria-hidden="true" />
            <span className="text-[13px] font-medium" style={{ color: "var(--text-dim)" }}>
              {t("synced")}
            </span>
          </div>
        )}
        {showUser && (
          <div className="relative" ref={menuRef}>
            <button
              ref={triggerRef}
              type="button"
              onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
              aria-expanded={menuOpen}
              aria-haspopup="true"
              aria-label={t("account.menu", { name })}
              className="press flex items-center gap-2 text-[13px] font-semibold rounded-full p-1 sm:pr-3.5 min-h-[40px] cursor-pointer"
              style={{ color: "var(--text)", border: "1px solid var(--border)", background: "transparent" }}
            >
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-full flex items-center justify-center font-display text-[13px] text-dark"
                style={{ background: `linear-gradient(135deg, ${colorFrom}, ${colorTo})` }}
              >
                {initial}
              </span>
              <span className="hidden sm:inline">{name}</span>
              <ChevronDown size={12} aria-hidden="true" />
            </button>
            {(menuOpen || menuClosing) && (
              <div
                className={`glass-popover absolute right-0 top-full mt-2 rounded-2xl py-2 min-w-[220px] z-50 ${menuClosing ? "materialize-exit" : "materialize-enter"}`}
              >
                <div className="px-4 py-2" style={{ borderBottom: "1px solid var(--border)" }}>
                  <div className="text-sm font-medium" style={{ color: "var(--text)" }}>{name}</div>
                  <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    ID: {profile?.userId || "—"}
                  </div>
                </div>
                <div className="sm:hidden py-1" style={{ borderBottom: "1px solid var(--border)" }}>
                  {routing.locales.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => switchLocale(l)}
                      aria-current={l === locale ? "true" : undefined}
                      className={itemClass}
                      style={{ color: l === locale ? "var(--accent-text)" : "var(--text-dim)" }}
                    >
                      <span className="text-base leading-none" aria-hidden="true">{LOCALE_FLAGS[l]}</span>
                      <span>{LOCALE_LABELS[l]}</span>
                    </button>
                  ))}
                </div>
                <div className="py-1">
                  <Link href={sectionHref(getSection("settings"))} onClick={() => closeMenu()} className={itemClass} style={{ color: "var(--text-dim)" }}>
                    <Settings size={14} aria-hidden="true" />
                    {t("sections.settings.label")}
                  </Link>
                  <button
                    type="button"
                    onClick={() => { closeMenu(); logout(); }}
                    className={itemClass}
                    style={{ color: "var(--text-dim)" }}
                  >
                    <LogOut size={14} aria-hidden="true" />
                    {t("settings.disconnect")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
