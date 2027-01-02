"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  isStaleDeploymentError,
  reloadForLatestDeployment,
} from "@/lib/utils/deployment-skew";

interface ShopErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ShopError({ error, reset }: ShopErrorProps) {
  const isStale = isStaleDeploymentError(error);

  useEffect(() => {
    console.error("[ShopError]", error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-2xl flex-col items-center justify-center px-4 py-12 text-center sm:px-6">
      <div className="mm-bezel w-full">
        <div className="mm-bezel-core p-6 sm:p-10">
        <span className="inline-flex rounded-full bg-[#FEE2E2] px-3 py-1 text-xs font-bold text-[#B91C1C]">
          {isStale ? "Оновлення сайту" : "Тимчасова помилка"}
        </span>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-[#0B1220] sm:text-3xl">
          {isStale ? "Доступна нова версія сторінки" : "Не вдалося завантажити сторінку"}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#475569] sm:text-base">
          {isStale
            ? "Сайт щойно оновився. Оновіть сторінку, щоб продовжити роботу."
            : "Можливо, стався короткочасний збій з’єднання. Спробуйте оновити сторінку або перейдіть до каталогу."}
        </p>

        <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={isStale ? reloadForLatestDeployment : reset}
            className="inline-flex h-11 min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-[#1338BE] px-6 text-sm font-semibold text-white transition-all hover:bg-[#0B5FFF] active:scale-[0.98]"
          >
            {isStale ? "Оновити сторінку" : "Спробувати ще раз"}
          </button>
          <Link
            href="/shop"
            className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-6 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
          >
            На головну вітрини
          </Link>
        </div>
        </div>
      </div>
    </main>
  );
}
