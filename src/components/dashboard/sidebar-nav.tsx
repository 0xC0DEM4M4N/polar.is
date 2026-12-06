"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/lib/i18n/navigation";
import { isSectionActive, sectionHref, sectionsByGroup } from "@/components/dashboard/nav-config";

/**
 * Grouped section list, rendered from nav-config.ts. Used both as the
 * desktop sidebar and inside the mobile drawer, so the two never drift.
 */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const t = useTranslations("dashboard");
  const pathname = usePathname();

  return (
    <nav aria-label={t("nav.label")} className="h-full overflow-y-auto">
      <div className="px-2.5 py-4 space-y-5">
        {sectionsByGroup().map(({ group, sections }) => (
          <div key={group}>
            <h2
              id={`nav-group-${group}`}
              className="eyebrow px-3 mb-1.5"
              style={{ color: "var(--text-muted)" }}
            >
              {t(`nav.groups.${group}`)}
            </h2>
            <ul aria-labelledby={`nav-group-${group}`} className="space-y-0.5">
              {sections.map((section) => {
                const href = sectionHref(section);
                const active = isSectionActive(section, pathname);
                const Icon = section.icon;
                return (
                  <li key={section.id}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`nav-item press flex items-center gap-3 min-h-[44px] rounded-[14px] px-2.5 text-[14px] no-underline ${active ? "nav-item-active" : ""}`}
                      style={"color" in section ? ({ "--chip": section.color, "--chip-ink": "#ffffff" } as React.CSSProperties) : undefined}
                    >
                      <span className="nav-chip" aria-hidden="true">
                        <Icon size={15} strokeWidth={2.2} />
                      </span>
                      <span>{t(`sections.${section.id}.label`)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  );
}
