import "./globals.css";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { AppToaster } from "@/components/toaster";
import { Providers } from "@/app/providers";
import { FloatingCart } from "@/components/floating-cart";

export const metadata: Metadata = {
  title: "Orbis Store",
  description: "Orbis Network webstore powered by Tebex Headless",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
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
