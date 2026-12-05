import type { Metadata } from "next";
import { CartPageContent } from "@/components/shop/CartPageContent";

export const metadata: Metadata = { title: "Кошик", robots: { index: false, follow: true } };

export default function Page() { return <CartPageContent />; }
