import "./globals.css";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AppToaster } from "@/components/toaster";
import { Providers } from "@/app/providers";
import { FloatingCart } from "@/components/floating-cart";
import { getSiteConfig } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Orbis Store",
  description: "Orbis Network webstore powered by Tebex Headless",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cfg = await getSiteConfig();
  const bgUrl = cfg.theme?.backgroundImageUrl || "";
  const bgOverlay = cfg.theme?.backgroundOverlay || "rgba(0,0,0,0.55)";
  const bgPos = cfg.theme?.backgroundPosition || "center";

  return (
    <html lang="en">
      <body>
        <Providers>
          {bgUrl ? (
            <div className="pointer-events-none fixed inset-0 -z-10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={bgUrl}
                alt=""
                className="h-full w-full object-cover opacity-60"
                style={{ objectPosition: bgPos }}
              />
              <div className="absolute inset-0" style={{ background: bgOverlay }} />
            </div>
          ) : (
            <div className="pointer-events-none fixed inset-0 -z-10 bg-bg" />
          )}
          <SiteHeader />
          <main className="mx-auto max-w-6xl px-4 pb-16 pt-8">{children}</main>
          <SiteFooter />
          <FloatingCart />
          <AppToaster />
        </Providers>
      </body>
    </html>
  );
}
