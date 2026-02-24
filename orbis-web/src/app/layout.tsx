import type { ReactNode } from "react";
import "./globals.css";
import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getThemeCss } from "@/lib/design-console";
import { pickRandomGradient } from "@/lib/brand-gradients";
import { getSiteSettings, getStoreSettings, getThemeSettings } from "@/lib/settings";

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
  const [theme, site, store] = await Promise.all([getThemeSettings(), getSiteSettings(), getStoreSettings()]);
  const designCss = getThemeCss(site.theme);

  const bgUrl = store.backgroundImageUrl?.trim() || "/images/bg-placeholder.jpg";
  const bgGradient = pickRandomGradient((site.theme ?? {}) as Record<string, unknown>);
  const centerGradient = `linear-gradient(160deg, ${bgGradient[0]}22 0%, ${bgGradient[1]}26 45%, ${(bgGradient[2] ?? bgGradient[0])}22 100%)`;

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <style id="design-console-vars" dangerouslySetInnerHTML={{ __html: designCss }} />
      </head>
      <body
        className="min-h-screen bg-cover bg-fixed bg-center text-white"
        style={{
          fontFamily: theme.fontSans,
          fontSize: theme.baseFontSize,
          backgroundImage: `url(${bgUrl})`,
        }}
      >
        <Providers>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-slate-900"
          >
            Skip to main content
          </a>

          <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col bg-[#0f1014]/92 shadow-[0_0_0_1px_rgba(255,255,255,0.05)]" style={{ backgroundImage: centerGradient }}>
            <SiteHeader />
            <main id="main-content" className="flex-1 px-4 pb-12 pt-8 sm:px-6">
              {children}
            </main>
          </div>

          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
