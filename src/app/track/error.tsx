"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import {
  isStaleDeploymentError,
  reloadForLatestDeployment,
} from "@/lib/utils/deployment-skew";

export default function TrackError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isStale = isStaleDeploymentError(error);

  useEffect(() => {
    console.error("Public tracking error:", error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-lg flex-col items-center justify-center px-4 py-12 sm:py-16">
      <div className="w-full space-y-6 rounded-[2rem] border border-[#DDE4F0] bg-white p-7 text-center sm:p-8">
        <div className="flex justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF2F2] text-[#DC2626]">
            <AlertTriangle className="h-7 w-7" />
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-xl font-bold tracking-tight text-[#0B1220] text-balance sm:text-2xl">
            {isStale ? "Доступна нова версія сторінки" : "Щось пішло не так"}
          </h1>
          <p className="text-sm leading-relaxed text-[#475569]">
            {isStale
              ? "Сервіс щойно оновився. Оновіть сторінку, щоб переглянути статус заявки."
              : "Сталася помилка під час завантаження інформації про заявку. Спробуйте оновити сторінку або поверніться до пошуку."}
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={isStale ? reloadForLatestDeployment : () => reset()}
            className="btn-press flex h-11 w-full cursor-pointer items-center justify-center rounded-full bg-[#1338BE] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
          >
            {isStale ? "Оновити сторінку" : "Спробувати знову"}
          </button>
          <Link
            href="/track"
            className="flex h-11 w-full items-center justify-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-5 text-sm font-semibold text-[#0B1220] transition-colors hover:bg-[#EDF1FA]"
          >
            Повернутися до пошуку
          </Link>
        </div>
      </div>
    </main>
  );
}
