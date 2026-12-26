import Link from "next/link";

export default function ShopNotFound() {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center sm:px-6">
      <div className="mm-bezel w-full">
        <div className="mm-bezel-core p-6 sm:p-10">
        <span className="inline-flex rounded-full bg-[#EEF3FF] px-3 py-1 text-xs font-bold text-[#1338BE]">
          404 · Сторінку не знайдено
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl">
          Товар або сторінка вже недоступні
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#475569] sm:text-base">
          Можливо, цей пристрій вже знайшов свого власника або посилання застаріло.
          Перегляньте актуальні пропозиції в каталозі.
        </p>

        <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Link
            href="/shop/catalog"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full bg-[#1338BE] px-6 text-sm font-semibold text-white transition-all hover:bg-[#0B5FFF] active:scale-[0.98]"
          >
            Каталог техніки
          </Link>
          <Link
            href="/shop/accessories"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-6 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
          >
            Аксесуари
          </Link>
          <Link
            href="/shop"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full px-4 text-sm font-semibold text-[#475569] transition-colors hover:text-[#1338BE]"
          >
            На головну
          </Link>
        </div>
        </div>
      </div>
    </main>
  );
}
