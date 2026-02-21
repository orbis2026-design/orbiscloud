import "./globals.css";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { AppToaster } from "@/components/toaster";
import { Providers } from "@/app/providers";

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
          <AppToaster />
        </Providers>
      </body>
    </html>
  );
}
