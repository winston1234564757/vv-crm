import type { Metadata } from "next";
import { PublicRepairReport } from "@/components/track/PublicRepairReport";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Звіт про ремонт — MobiMarket Care",
  description: "Відомості про ремонт, виконані роботи та гарантію MobiMarket.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function CareRepairPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicRepairReport token={token} care />;
}
