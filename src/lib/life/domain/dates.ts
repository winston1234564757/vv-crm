export type ZonedDateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** UTC millis for a wall-clock tuple; setUTCFullYear keeps years 0-99 literal. */
function utcMillis(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime();
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/** Calendar fields of an instant as seen in an IANA time zone. */
export function zonedDateParts(instant: Date, timeZone: string): ZonedDateParts {
  const parts = getPartsFormatter(timeZone).formatToParts(instant);
  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const found = parts.find((part) => part.type === type);
    return found ? Number(found.value) : Number.NaN;
  };
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second'),
  };
}

/** Local wall time minus UTC at the given instant, in milliseconds (e.g. +7200000 for Kyiv winter). */
export function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const instantMs = Math.floor(instant.getTime() / 1000) * 1000;
  const parts = zonedDateParts(instant, timeZone);
  return utcMillis(parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second) - instantMs;
}

/** Converts a wall-clock time in timeZone to the matching UTC instant. */
function utcFromLocal(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string,
): Date {
  const wallMs = utcMillis(year, month, day, hour, minute, second);
  let guessMs = wallMs;
  // Two fixed-point passes: spring-forward gaps normalize forward, fall-back overlaps settle on the winter (standard) variant.
  for (let pass = 0; pass < 2; pass += 1) {
    const offset = timeZoneOffsetMs(new Date(guessMs), timeZone);
    guessMs = wallMs - offset;
  }
  return new Date(guessMs);
}

/** Returns YYYY-MM-DD for the given instant in an IANA time zone. */
export function dateInTimeZone(timeZone: string, now: Date = new Date()): string {
  const { year, month, day } = zonedDateParts(now, timeZone);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Strict YYYY-MM-DD calendar date check (rejects 2026-02-30, timestamps, etc.). */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(utcMillis(year, month, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** UTC bounds [00:00 local day, 00:00 next local day) for a calendar date in timeZone. */
export function zonedDayRangeUtc(timeZone: string, isoDate: string): { startUtc: string; endUtc: string } {
  if (!isValidIsoDate(isoDate)) throw new RangeError(`Invalid ISO date: ${isoDate}`);
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const start = utcFromLocal(year, month, day, 0, 0, 0, timeZone);
  const nextDay = new Date(utcMillis(year, month, day) + 24 * 60 * 60 * 1000);
  const end = utcFromLocal(
    nextDay.getUTCFullYear(),
    nextDay.getUTCMonth() + 1,
    nextDay.getUTCDate(),
    0,
    0,
    0,
    timeZone,
  );
  return { startUtc: start.toISOString(), endUtc: end.toISOString() };
}

/** Converts an HTML datetime-local value (YYYY-MM-DDTHH:mm) in timeZone to a UTC ISO string; invalid -> null. */
export function zonedLocalInputToUtcIso(local: string, timeZone: string): string | null {
  const match = LOCAL_DATE_TIME.exec(local);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour > 23 || minute > 59) return null;
  if (!isValidIsoDate(`${match[1]}-${match[2]}-${match[3]}`)) return null;
  try {
    return utcFromLocal(year, month, day, hour, minute, 0, timeZone).toISOString();
  } catch {
    return null;
  }
}

/** Formats a UTC ISO instant as YYYY-MM-DDTHH:mm in timeZone; invalid input -> ''. */
export function utcIsoToZonedLocalInput(iso: string, timeZone: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return '';
  try {
    const { year, month, day, hour, minute } = zonedDateParts(instant, timeZone);
    return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}T${pad(hour, 2)}:${pad(minute, 2)}`;
  } catch {
    return '';
  }
}

/** Formats a UTC ISO instant for UI as DD.MM.YYYY HH:mm in timeZone; invalid input -> ''. */
export function formatDateTimeInTimeZone(iso: string, timeZone: string): string {
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return '';
  try {
    const { year, month, day, hour, minute } = zonedDateParts(instant, timeZone);
    return `${pad(day, 2)}.${pad(month, 2)}.${pad(year, 4)} ${pad(hour, 2)}:${pad(minute, 2)}`;
  } catch {
    return '';
  }
}
