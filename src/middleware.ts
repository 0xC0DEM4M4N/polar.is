import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./lib/i18n/routing";
import { findSectionById, sectionHref } from "./components/dashboard/nav-config";

const intl = createMiddleware(routing);

export default function middleware(request: NextRequest) {
  // Before the sidebar, sections were tabs at /<locale>/dashboard?tab=<id>.
  // Send those links to the section's own route so old bookmarks still work.
  const { pathname, searchParams } = request.nextUrl;
  const match = pathname.match(/^\/([a-z]{2}-[a-z]{2})\/dashboard\/?$/);
  const section = match ? findSectionById(searchParams.get("tab")) : undefined;
  if (match && section) {
    const url = request.nextUrl.clone();
    url.pathname = `/${match[1]}${sectionHref(section)}`;
    url.searchParams.delete("tab");
    return NextResponse.redirect(url);
  }
  return intl(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
