"use client";

import { useEffect } from "react";
import { IconGrid } from "@/components/icons";
import {
  isStaleDeploymentError,
  reloadForLatestDeployment,
  STALE_DEPLOYMENT_MESSAGE,
  STALE_DEPLOYMENT_TITLE,
} from "@/lib/utils/deployment-skew";
import { parseError } from "@/lib/utils/errors";

export default function StoreLaunchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isStale = isStaleDeploymentError(error);

  useEffect(() => {
    console.error(error);
  }, [error]);

  const isRelationError =
    !isStale &&
    error?.message?.includes("relation") &&
    error?.message?.includes("does not exist");

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] p-6 text-center animate-fade-in">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-rose/10 text-rose mb-4">
        <IconGrid size={32} />
      </div>
      <h2 className="text-xl font-bold tracking-tight text-text-primary mb-2 text-balance">
        {isStale ? STALE_DEPLOYMENT_TITLE : "Помилка завантаження дашборду"}
      </h2>
      <p className="text-sm text-text-secondary max-w-md mb-6">
        {isStale
          ? STALE_DEPLOYMENT_MESSAGE
          : isRelationError
            ? "Схоже, таблиці для цього розділу відсутні в базі даних. Будь ласка, виконайте міграцію (npx supabase db push) на вашому сервері."
            : parseError(error) || "Сталася невідома помилка при отриманні даних."}
      </p>
      <button
        type="button"
        onClick={isStale ? reloadForLatestDeployment : reset}
        className="btn-press cursor-pointer rounded-xl bg-violet px-6 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-violet-60"
      >
        {isStale ? "Оновити сторінку" : "Спробувати знову"}
      </button>
    </div>
  );
}
