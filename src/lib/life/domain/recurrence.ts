export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';

export type RecurrenceRule = { freq: RecurrenceFreq; interval: number };

type DateParts = { year: number; month: number; day: number };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseIsoDate(value: string, label: string): DateParts {
  const match = ISO_DATE.exec(value);
  if (!match) throw new RangeError(`Invalid ${label}: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new RangeError(`Invalid ${label}: ${value}`);
  }
  return { year, month, day };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = parseIsoDate(isoDate, 'isoDate');
  const next = addDays(parts, days);
  return formatIsoDate(next.year, next.month, next.day);
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addDays(current: DateParts, days: number): DateParts {
  const date = new Date(Date.UTC(current.year, current.month - 1, current.day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/**
 * Returns the next due date (YYYY-MM-DD) for a recurring task.
 * Date-only arithmetic goes through UTC to stay independent of the runtime time zone/DST.
 */
export function nextTaskDueDate(currentDue: string, anchorDate: string, rule: RecurrenceRule): string {
  const current = parseIsoDate(currentDue, 'currentDue');
  const anchor = parseIsoDate(anchorDate, 'anchorDate');
  if (!Number.isSafeInteger(rule.interval) || rule.interval < 1) {
    throw new RangeError(`Invalid recurrence interval: ${rule.interval}`);
  }

  let target: DateParts;
  switch (rule.freq) {
    case 'daily':
      target = addDays(current, rule.interval);
      break;
    case 'weekly':
      target = addDays(current, 7 * rule.interval);
      break;
    case 'monthly': {
      const monthIndex = current.year * 12 + (current.month - 1) + rule.interval;
      const year = Math.floor(monthIndex / 12);
      const month = (monthIndex % 12) + 1;
      target = { year, month, day: Math.min(anchor.day, daysInMonth(year, month)) };
      break;
    }
    case 'yearly': {
      const year = current.year + rule.interval;
      target = { year, month: anchor.month, day: Math.min(anchor.day, daysInMonth(year, anchor.month)) };
      break;
    }
    default:
      throw new RangeError(`Invalid recurrence frequency: ${(rule as { freq: string }).freq}`);
  }

  return formatIsoDate(target.year, target.month, target.day);
}
