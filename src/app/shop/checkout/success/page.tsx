import type { Metadata } from "next";
import { SavedConfirmation } from "@/components/shop/CheckoutSuccess";

export const metadata: Metadata = { title: "Підтвердження замовлення", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ receipt?: string | string[] }>;
}) {
  const { receipt } = await searchParams;
  return <SavedConfirmation receiptKey={typeof receipt === "string" ? receipt : ""} />;
}
