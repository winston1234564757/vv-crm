import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  applicationName: "MobiMarket Care",
  manifest: "/care.webmanifest",
  appleWebApp: { capable: true, title: "MobiMarket Care", statusBarStyle: "default" },
  icons: { apple: "/care-icon.png" },
};

export default function CareLayout({ children }: { children: ReactNode }) {
  return children;
}
