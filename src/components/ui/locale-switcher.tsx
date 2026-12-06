"use client";

import { useLocale } from "next-intl";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { routing } from "@/lib/i18n/routing";
import { usePathname, useRouter } from "@/lib/i18n/navigation";

export const LOCALE_FLAGS: Record<string, string> = {
  "en-gb": "🇬🇧",
  "en-us": "🇺🇸",
  "fr-fr": "🇫🇷",
};

export const LOCALE_LABELS: Record<string, string> = {
  "en-gb": "English (UK)",
  "en-us": "English (US)",
  "fr-fr": "Français",
};

export function LocaleSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  function switchLocale(newLocale: string) {
    // Same page, other locale: the i18n router swaps the prefix for us.
    router.replace(pathname, { locale: newLocale });
    setOpen(false);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="true"
        className="press flex items-center gap-1.5 text-xs font-medium rounded-full px-3 min-h-[36px] cursor-pointer"
        style={{ background: "var(--surface-light)", border: "1px solid var(--border)", color: "var(--text-dim)" }}
      >
        <span className="text-base leading-none" aria-hidden="true">{LOCALE_FLAGS[locale]}</span>
        <span>{LOCALE_LABELS[locale]}</span>
        <ChevronDown size={12} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="glass-popover materialize-enter absolute right-0 top-full mt-2 rounded-2xl py-2 min-w-[180px] z-50"
        >
          {routing.locales.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              onClick={() => switchLocale(l)}
              aria-current={l === locale ? "true" : undefined}
              className="menu-item w-full text-left px-4 min-h-[36px] text-xs cursor-pointer flex items-center gap-2"
              style={{ color: l === locale ? "var(--accent-text)" : "var(--text-dim)" }}
            >
              <span className="text-base leading-none" aria-hidden="true">{LOCALE_FLAGS[l]}</span>
              <span>{LOCALE_LABELS[l]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
