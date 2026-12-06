"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Monitor, Moon, Sun } from "lucide-react";

const ORDER = ["system", "light", "dark"] as const;
type ThemeChoice = (typeof ORDER)[number];

/** Cycles System → Light → Dark. The label states the current theme and what a press does. */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const t = useTranslations("theme");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="theme-btn" aria-hidden="true" />;
  }

  const current: ThemeChoice = (ORDER as readonly string[]).includes(theme ?? "") ? (theme as ThemeChoice) : "system";
  const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
  const Icon = current === "light" ? Sun : current === "dark" ? Moon : Monitor;
  const label = t("switch", { current: t(current), next: t(next) });

  return (
    <button type="button" className="theme-btn" onClick={() => setTheme(next)} aria-label={label} title={label}>
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}
