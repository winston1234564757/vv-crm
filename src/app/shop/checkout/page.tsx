import type { Metadata } from "next";
import { CheckoutForm } from "@/components/shop/CheckoutForm";

export const metadata: Metadata = { title: "Оформлення замовлення", robots: { index: false, follow: true } };

export default function Page() { return <CheckoutForm />; }
