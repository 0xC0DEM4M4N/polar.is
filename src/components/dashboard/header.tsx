"use client";

import { useState, useRef, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { useAuth } from "@/components/providers/auth-provider";
import { Logo } from "@/components/ui/logo";
import { LocaleSwitcher } from "@/components/ui/locale-switcher";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { routing } from "@/lib/i18n/routing";
import Link from "next/link";

const FLAGS: Record<string, string> = {
  "en-gb": "🇬🇧",
  "en-us": "🇺🇸",
  "fr-fr": "🇫🇷",
};

const LABELS: Record<string, string> = {
  "en-gb": "English (UK)",
  "en-us": "English (US)",
  "fr-fr": "Français",
};

export function DashboardHeader() {
  const { isLoggedIn, isDemo, profile, logout, deleteAccount } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuClosing, setMenuClosing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  function switchLocale(newLocale: string) {
    const newPath = pathname.replace(`/${locale}`, `/${newLocale}`);
    router.push(newPath);
    closeMenu();
  }

  // Mirror the entrance with a matching exit instead of the menu just
  // vanishing — same path in, same path out (spatial consistency).
  function closeMenu() {
    setMenuClosing(true);
    window.setTimeout(() => {
      setMenuOpen(false);
      setMenuClosing(false);
    }, 120);
  }

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node) && menuOpen) {
        closeMenu();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const showUser = isLoggedIn || isDemo;
  const name = profile?.name || "Polar User";
  const initial = name.charAt(0).toUpperCase();
  const colorFrom = profile?.colorFrom || "#5DCAA5";
  const colorTo = profile?.colorTo || "#1D9E75";

  return (
    <header
      className="translucent flex items-center justify-between px-4 sm:px-8 lg:px-10 py-5 sticky top-0 z-40"
      style={{
        background: "rgba(12,12,20,0.75)",
        borderBottom: "1px solid var(--border)",
        borderTop: "1px solid rgba(255,255,255,0.06)",
        backdropFilter: "blur(20px) saturate(160%)",
        WebkitBackdropFilter: "blur(20px) saturate(160%)",
      }}
    >
      <Link href="/" className="flex items-center gap-2.5 no-underline">
        <Logo />
        <span className="font-serif text-xl font-bold tracking-tight" style={{ color: "var(--text)" }}>
          polar<span className="text-mint">.</span>
          <span style={{ opacity: 0.35 }}>is</span>
        </span>
      </Link>

      <div className="flex items-center gap-3">
        <div className="hidden sm:block">
          <LocaleSwitcher />
        </div>
        <ThemeToggle />
        {showUser && (
          <div className="last-sync hidden sm:flex items-center">
            <span className="sync-dot" />
            <span className="text-[11px] tracking-wide" style={{ color: "var(--text-muted)" }}>
              SYNCED JUST NOW
            </span>
          </div>
        )}
        {showUser && (
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
              className="press flex items-center gap-2 text-xs rounded-lg px-3 py-1.5 cursor-pointer"
              style={{
                color: "var(--text-dim)",
                border: "1px solid var(--border)",
                background: "transparent",
              }}
            >
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center font-serif text-[11px] font-bold text-dark"
                style={{ background: `linear-gradient(135deg, ${colorFrom}, ${colorTo})` }}
              >
                {initial}
              </div>
              <span className="hidden sm:inline">{name}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {(menuOpen || menuClosing) && (
              <div
                className={`absolute right-0 top-full mt-2 rounded-xl py-2 min-w-[220px] z-50 ${menuClosing ? "materialize-exit" : "materialize-enter"}`}
                style={{
                  background: "var(--surface)",
                  border: "1px solid var(--border)",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
                }}
              >
                <div className="px-4 py-2" style={{ borderBottom: "1px solid var(--border)" }}>
                  <div className="text-sm font-medium" style={{ color: "var(--text)" }}>{name}</div>
                  <div className="text-[10px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                    ID: {profile?.userId || "—"}
                  </div>
                </div>
                <div className="sm:hidden">
                  {routing.locales.map((l) => (
                    <button
                      key={l}
                      onClick={() => switchLocale(l)}
                      className="w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer flex items-center gap-2"
                      style={{ color: l === locale ? "#5DCAA5" : "var(--text-dim)", background: "transparent" }}
                    >
                      <span className="text-base leading-none">{FLAGS[l]}</span>
                      <span>{LABELS[l]}</span>
                    </button>
                  ))}
                  <div style={{ borderTop: "1px solid var(--border)", margin: "4px 0" }} />
                </div>
                <button
                  onClick={closeMenu}
                  className="w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer"
                  style={{ color: "var(--text-dim)", background: "transparent" }}
                >
                  Settings
                </button>
                <button
                  onClick={() => { closeMenu(); logout(); }}
                  className="w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer"
                  style={{ color: "var(--text-dim)", background: "transparent" }}
                >
                  Disconnect
                </button>
                <div style={{ borderTop: "1px solid var(--border)", margin: "4px 0" }} />
                <button
                  onClick={() => { closeMenu(); deleteAccount(); }}
                  className="w-full text-left px-4 py-2 text-xs transition-colors cursor-pointer"
                  style={{ color: "var(--text-dim)", background: "transparent" }}
                >
                  Delete Data
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
