export const PC_SESSION_COOKIE = "vv_pc_session_day";
const KYIV_TZ = "Europe/Kyiv";

const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

/**
 * Перевіряє, чи запит/браузер належить десктопному ПК (а не телефону чи планшету).
 */
export function isDesktopUserAgent(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  return !MOBILE_UA_REGEX.test(userAgent);
}

/**
 * Повертає дату (YYYY-MM-DD) і час у таймзоні Europe/Kyiv.
 */
export function getKyivTimeParts(now: Date = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: KYIV_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  const year = get("year");
  const month = get("month");
  const day = get("day");
  // Intl з hour12: false іноді повертає "24" опівночі
  const rawHour = Number(get("hour"));
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(get("minute"));
  const second = Number(get("second"));

  return {
    dateKey: `${year}-${month}-${day}`,
    hour,
    minute,
    second,
  };
}

export function getKyivDateKey(now: Date = new Date()): string {
  return getKyivTimeParts(now).dateKey;
}

/**
 * Повертає true, якщо зміна для `sessionDateKey` вже завершилась:
 * або настав інший календарний день у Києві, або вже >= 23:59 поточного дня.
 */
export function isShiftExpired(
  sessionDateKey: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!sessionDateKey) return false;
  const { dateKey, hour, minute } = getKyivTimeParts(now);
  if (sessionDateKey !== dateKey) return true;
  return hour === 23 && minute >= 59;
}

/**
 * Скільки мілісекунд залишилося до 23:59:00 за Київським часом.
 * Якщо вже >= 23:59:00, повертає 0.
 */
export function msUntilKyiv2359(now: Date = new Date()): number {
  const { hour, minute, second } = getKyivTimeParts(now);
  if (hour === 23 && minute >= 59) return 0;

  const currentSeconds = hour * 3600 + minute * 60 + second;
  const targetSeconds = 23 * 3600 + 59 * 60;
  return Math.max(0, (targetSeconds - currentSeconds) * 1000);
}

export function getCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : null;
}

export function setDesktopSessionCookie(dateKey: string = getKyivDateKey()): void {
  if (typeof document === "undefined") return;
  // max-age 2 дні, щоб cookie дожила до ранку і proxy.ts побачив вчорашню дату
  document.cookie = `${PC_SESSION_COOKIE}=${encodeURIComponent(dateKey)}; path=/; max-age=172800; SameSite=Lax`;
}

export function clearDesktopSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${PC_SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}
