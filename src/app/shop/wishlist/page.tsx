import type { Metadata } from "next";
import { WishlistPageContent } from "@/components/shop/WishlistPageContent";

export const metadata: Metadata = { title: "Обране", robots: { index: false, follow: true } };

export default function Page() { return <WishlistPageContent />; }
