import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

// Locale-aware wrappers around Next's navigation APIs. Use these instead of
// `next/link` / `next/navigation` for in-app links so the current locale is
// kept (a bare `href="/settings"` would drop it and bounce through the
// middleware's default-locale redirect).
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
