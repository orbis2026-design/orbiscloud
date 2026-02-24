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
      <body className="min-h-screen bg-[url('/images/bg-placeholder.jpg')] bg-fixed bg-cover bg-center text-white">
        <Providers>
          <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col bg-[#0f1014]/95 shadow-[0_0_0_1px_rgba(255,255,255,0.05)]">
            <SiteHeader />
            <main className="flex-1 px-4 pb-12 pt-8 sm:px-6">{children}</main>
          </div>
          <SiteFooter />
          <FloatingCart />
          <AppToaster />
        </Providers>
      </body>
    </html>
  );
}
