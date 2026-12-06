import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
};

export default withNextIntl(nextConfig);

// Enables local Cloudflare bindings (KV, Workers AI) for `next dev` only.
// It talks to your Cloudflare account to emulate remote bindings like AI,
// so running it during `next build` would make every build need a login.
if (process.env.NODE_ENV === "development") {
  initOpenNextCloudflareForDev();
}
