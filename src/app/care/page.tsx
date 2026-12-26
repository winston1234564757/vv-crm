import type { Metadata } from "next";
import { CareClientShell } from "@/components/care/CareClientShell";

export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
  title: "MobiMarket Care",
  description: "Гарантійний паспорт, звіт про ремонт та сервіс MobiMarket.",
  alternates: { canonical: "/care" },
};

export default async function CarePage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const token = typeof t === "string" ? t : t == null ? null : "";
  return <CareClientShell key={token ?? "home"} initialToken={token} />;
}
