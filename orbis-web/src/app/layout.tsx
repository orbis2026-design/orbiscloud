import type { ReactNode } from "react";
import "./globals.css";
import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getSiteSettings, getThemeSettings } from "@/lib/settings";
import { getThemeCss } from "@/lib/design-console";
import { pickRandomGradient } from "@/lib/brand-gradients";

export const metadata: Metadata = {
  title: "Orbis Network",
  description: "Orbis Network store and website.",
  openGraph: {
    title: "Orbis Network",
    description: "Orbis Network store and website.",
    type: "website",
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const theme = await getThemeSettings();
  const site = await getSiteSettings();
  const designCss = getThemeCss(site.theme);
  const bg = theme.backgroundImageUrl?.trim() ? `url(${theme.backgroundImageUrl})` : "";
  const bgGradient = pickRandomGradient((site.theme ?? {}) as Record<string, unknown>);
  const vividBackground = `radial-gradient(circle at 12% 20%, ${bgGradient[0]}66 0%, transparent 45%), radial-gradient(circle at 85% 10%, ${bgGradient[1]}66 0%, transparent 40%), radial-gradient(circle at 40% 85%, ${(bgGradient[2] ?? bgGradient[0])}55 0%, transparent 50%)`;

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style id="design-console-vars" dangerouslySetInnerHTML={{ __html: designCss }} />
      </head>
      <body style={{ fontFamily: theme.fontSans, fontSize: theme.baseFontSize }}>
        <Providers>
          <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900">
            Skip to main content
          </a>
          <div className="min-h-screen">
            <div className="fixed inset-0 -z-10">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: bg || undefined }}
              />
              <div className="absolute inset-0" style={{ background: vividBackground, filter: "saturate(1.55) contrast(1.2)" }} />
              <div className="absolute inset-0" style={{ background: theme.backgroundOverlay }} />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/20 via-slate-950/75 to-slate-950" />
            </div>

            <SiteHeader />
            <main id="main-content" className="container py-10">{children}</main>
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}
