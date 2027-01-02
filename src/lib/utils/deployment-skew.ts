export const STALE_DEPLOYMENT_TITLE = "Доступне оновлення CRM";

export const STALE_DEPLOYMENT_MESSAGE =
  "На сервері щойно оновилася версія системи. Оновіть сторінку, щоб продовжити роботу без помилок.";

export const STALE_DEPLOYMENT_FORM_MESSAGE =
  "CRM щойно оновилася на сервері. Запам'ятайте або скопіюйте введені дані та оновіть сторінку (F5), щоб зберегти запис.";

const STALE_ACTION_ERROR_CODES = new Set(["E974", "E975"]);

const STALE_MESSAGE_PATTERNS: readonly RegExp[] = [
  /failed to find server action/i,
  /failed-to-find-server-action/i,
  /server action\b.*\bwas not found on the server/i,
  /\bchunkloaderror\b/i,
  /loading (?:css )?chunk \S+ failed/i,
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
];

function extractErrorDetails(error: unknown): {
  name: string;
  message: string;
  nextErrorCode: string;
} {
  if (typeof error === "string") {
    return { name: "", message: error, nextErrorCode: "" };
  }

  if (typeof error !== "object" || error === null) {
    return { name: "", message: "", nextErrorCode: "" };
  }

  const record = error as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name : "";
  const message = typeof record.message === "string" ? record.message : "";
  const nextErrorCode =
    typeof record.__NEXT_ERROR_CODE === "string" ? record.__NEXT_ERROR_CODE : "";

  return { name, message, nextErrorCode };
}

/**
 * Розпізнає помилки розсинхрону клієнтського бандлу з новим деплоєм Next.js
 * (застарілий ID Server Action або видалений JS/CSS чанк). Для таких помилок
 * React `reset()` не допомагає — потрібне повне перезавантаження сторінки.
 */
export function isStaleDeploymentError(error: unknown): boolean {
  const { name, message, nextErrorCode } = extractErrorDetails(error);

  if (name === "ChunkLoadError") {
    return true;
  }

  if (nextErrorCode && STALE_ACTION_ERROR_CODES.has(nextErrorCode)) {
    return true;
  }

  if (!message) {
    return false;
  }

  return STALE_MESSAGE_PATTERNS.some((pattern) => pattern.test(message));
}

export function reloadForLatestDeployment(): void {
  if (typeof window !== "undefined") {
    window.location.reload();
  }
}
