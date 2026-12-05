import type { Metadata } from "next";
import { TradeInForm } from "@/components/shop/TradeInForm";

export const metadata: Metadata = { title: "Оцінка пристрою Trade-In", robots: { index: false, follow: true } };

export default async function Page({ searchParams }: { searchParams: Promise<{ device?: string }> }) {
  const { device } = await searchParams;
  return <TradeInForm desiredDeviceId={typeof device === "string" ? device : null} />;
}
