export default function ShopLoading() {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8" aria-busy="true" aria-label="Завантаження вітрини">
      {/* Hero Skeleton */}
      <div className="h-[340px] w-full animate-pulse rounded-[2rem] bg-[#E6ECF8] sm:h-[400px]" />

      {/* Bento Skeleton */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="h-56 animate-pulse rounded-[28px] bg-[#EAF0FF] lg:col-span-7" />
        <div className="h-56 animate-pulse rounded-[28px] bg-[#F1F8DC]/70 lg:col-span-5" />
      </div>

      {/* Product Grid Skeleton (2 cols on mobile, 4 on desktop) */}
      <div className="mt-10 grid grid-cols-2 gap-2.5 sm:gap-4 md:gap-5 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex flex-col overflow-hidden rounded-2xl border border-[#DDE4F0] bg-white p-2 sm:p-3"
          >
            <div className="aspect-[4/5] w-full animate-pulse rounded-xl bg-[#EDF1FA] sm:aspect-square" />
            <div className="mt-3 h-3 w-20 animate-pulse rounded-full bg-[#EDF1FA]" />
            <div className="mt-2 h-4 w-4/5 animate-pulse rounded-full bg-[#E2E8F6]" />
            <div className="mt-4 flex items-center justify-between gap-2">
              <div className="h-5 w-24 animate-pulse rounded-full bg-[#E2E8F6]" />
              <div className="h-11 w-24 animate-pulse rounded-full bg-[#EDF1FA]" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
