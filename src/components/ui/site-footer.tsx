import { useTranslations } from "next-intl";
import { siteConfig } from "@/lib/site-config";

/**
 * The one shared footer: copyright, the Polar disclaimer, icon credit and
 * the Buy Me a Coffee link. Used by the landing page and the dashboard.
 */
export function SiteFooter({ className = "" }: { className?: string }) {
  const t = useTranslations("footer");
  const year = new Date().getFullYear();

  return (
    <footer
      className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-6 text-[12px] ${className}`}
      style={{ color: "var(--text-muted)", borderColor: "var(--border)" }}
    >
      <p className="m-0">
        © {year} {siteConfig.name} · {t("disclaimer")}
      </p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span>{t("uicons")}</span>
        <a
          href={siteConfig.buyMeACoffeeUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t("coffeeLabel")}
          className="footer-link no-underline"
        >
          <span aria-hidden="true">☕ </span>
          {t("coffee")}
        </a>
      </div>
    </footer>
  );
}
