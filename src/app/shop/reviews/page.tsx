import type { Metadata } from "next";
import Link from "next/link";
import { MarketIcon } from "@/components/shop/MarketIcon";
import { getPublishedReviews } from "@/lib/data-reviews";
import { ReviewStories } from "@/components/shop/ReviewStories";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Відгуки клієнтів",
  alternates: { canonical: "/shop/reviews" },
};
export default async function ReviewsPage() {
  const rows = await getPublishedReviews();
  if (!rows.length) return (
    <main className="mx-auto max-w-xl px-4 py-10 sm:py-16">
      <section className="rounded-3xl border border-[#DDE4F0] bg-white p-6 sm:p-9">
        <MarketIcon name="phone" size={36} />
        <h1 className="mt-5 font-display text-2xl font-bold">Відгуки клієнтів</h1>
        <p className="mt-3 leading-relaxed text-[#475569]">Поки що опублікованих відгуків немає. Хочете поділитися досвідом покупки чи ремонту? Напишіть нам.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link href="/shop/contacts" className="rounded-full bg-[#1338BE] px-5 py-3 font-bold text-white">Контакти магазину</Link>
          <Link href="/shop" className="rounded-full bg-[#EDF1FA] px-5 py-3 font-bold text-[#1338BE]">На вітрину</Link>
        </div>
      </section>
    </main>
  );
  return (
    <main>
      <ReviewStories rows={rows} />
    </main>
  );
}
