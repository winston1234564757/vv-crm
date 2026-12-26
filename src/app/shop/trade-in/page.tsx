import type { Metadata } from "next";
import { TradeInPageClient } from "@/components/shop/TradeInPageClient";

const TRADE_IN_TITLE = "Викуп та обмін техніки (Trade-In)";
const TRADE_IN_DESCRIPTION =
  "Швидкий викуп та обмін смартфонів, ноутбуків і планшетів у МобіМаркет. Попередня оцінка за 15–30 хвилин у робочий час. Після огляду в магазині виплата одразу або доплата за іншу модель з гарантією.";

export const metadata: Metadata = {
  title: TRADE_IN_TITLE,
  description: TRADE_IN_DESCRIPTION,
  alternates: { canonical: "/shop/trade-in" },
  openGraph: {
    title: `${TRADE_IN_TITLE} — МобіМаркет`,
    description: TRADE_IN_DESCRIPTION,
    url: "/shop/trade-in",
    siteName: "МобіМаркет",
    type: "website",
    locale: "uk_UA",
  },
  twitter: {
    card: "summary_large_image",
    title: `${TRADE_IN_TITLE} — МобіМаркет`,
    description: TRADE_IN_DESCRIPTION,
  },
};

export default function ShopTradeInPage() {
  return <TradeInPageClient />;
}
