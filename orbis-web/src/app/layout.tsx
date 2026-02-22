import type { ReactNode } from "react";
import "./globals.css";
import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { getThemeSettings } from "@/lib/settings";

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
  const bg = theme.backgroundImageUrl?.trim() ? `url(${theme.backgroundImageUrl})` : "";

  return (
    <html lang="en" suppressHydrationWarning>
      <body style={{ fontFamily: theme.fontSans, fontSize: theme.baseFontSize }}>
        <Providers>
          <div className="min-h-screen">
            <div className="fixed inset-0 -z-10">
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: bg || undefined }}
              />
              <div className="absolute inset-0" style={{ background: theme.backgroundOverlay }} />
              <div className="absolute inset-0 bg-gradient-to-b from-slate-950/30 via-slate-950 to-slate-950" />
            </div>

            <SiteHeader />
            <main className="container py-10">{children}</main>
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}