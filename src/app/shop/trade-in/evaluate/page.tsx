import { availableForExchange } from "@/lib/exchange-options";
import type { Metadata } from "next";
import { TradeInForm } from "@/components/shop/TradeInForm";

export const metadata: Metadata = {
  title: "Оцінка для викупу та Trade-In",
  robots: { index: false, follow: true },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ device?: string; mode?: string }>;
}) {
  const { device, mode } = await searchParams;
  const buyout = mode === "buyout";
  const options = buyout ? [] : await availableForExchange().catch(() => []);
  const desiredDeviceId =
    !buyout && typeof device === "string" && /^[a-f0-9-]{36}$/i.test(device)
      ? device
      : null;
  return (
    <TradeInForm
      buyout={buyout}
      options={options}
      desiredDeviceId={desiredDeviceId}
    />
  );
}
