import type { Metadata, Viewport } from "next";
import { Space_Grotesk, Hanken_Grotesk, Inter, Unbounded, Onest } from "next/font/google";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

// Body / UI — humanist-neutral grotesk, carries labels, tables, forms, data
const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
});

// Display — geometric grotesk for headings and KPI numbers only
const space = Space_Grotesk({
  variable: "--font-space",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

// Cyrillic fallback — clean neutral grotesk for Ukrainian text (Hanken/Space lack Cyrillic)
const cyrillicFallback = Inter({
  variable: "--font-cyrillic",
  subsets: ["latin", "cyrillic"],
});

// Storefront Display — MobiMarket monumental geometric display font (native Cyrillic, variable)
const mmDisplay = Unbounded({
  variable: "--font-mm-display",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

// Storefront Body — MobiMarket clean humanist-geometric sans (native Cyrillic, variable)
const mmSans = Onest({
  variable: "--font-mm-sans",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#F6F8FC",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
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
    <html lang="uk" className={`${hanken.variable} ${space.variable} ${cyrillicFallback.variable} ${mmDisplay.variable} ${mmSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <QueryProvider>
          {children}
        </QueryProvider>
      </body>
    </html>
  );
}
