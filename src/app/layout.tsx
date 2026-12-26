import type { Metadata, Viewport } from "next";
import "@fontsource-variable/hanken-grotesk";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import "@fontsource-variable/unbounded";
import "@fontsource-variable/onest";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#F6F8FC",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  manifest: "/manifest.webmanifest",
  title: "МобіМаркет CRM — Майстерня та Продажі",
  description: "Система продажу техніки, аксесуарів та управління ремонтами МобіМаркет",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "МобіМаркет CRM",
  },
  formatDetection: {
    telephone: false,
  },
};

import { QueryProvider } from "@/providers/QueryProvider";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="uk" className="h-full antialiased">
      <body className="min-h-full">
        <QueryProvider>
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
