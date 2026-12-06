import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { getLocale } from "next-intl/server";
import "./globals.css";

// One variable family, two voices: normal width for reading, pushed wide
// (.font-display / .font-numeric) for headings and numbers.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "polar.is", template: "%s · polar.is" },
  description: "Your training data. Finally clear.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The middleware resolves the locale for every page, so <html lang> can
  // carry the real one instead of being left unset.
  const locale = await getLocale();
  return (
    <html lang={locale} suppressHydrationWarning className={`${archivo.variable} h-full antialiased`}>
      <body>{children}</body>
    </html>
  );
}
