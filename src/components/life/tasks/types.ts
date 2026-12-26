import { formatDateTimeInTimeZone } from '@/lib/life/domain/dates';
import type { RecurrenceRule } from '@/lib/life/domain/recurrence';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';

/** Serialisable result returned by every Life OS task/project server action. */
export type ActionResult = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  taskId?: string;
};

export const PRIORITY_LABELS: Record<number, string> = {
  0: 'Немає',
  1: 'Низький',
  2: 'Середній',
  3: 'Високий',
};

export const PRIORITY_VALUES = [0, 1, 2, 3] as const;

export const STATUS_LABELS = {
  todo: 'Активна',
  done: 'Виконана',
  cancelled: 'Скасована',
} as const;

export const RECURRENCE_LABELS = {
  daily: 'Щодня',
  weekly: 'Щотижня',
  monthly: 'Щомісяця',
  yearly: 'Щороку',
} as const;

export const RECURRENCE_FREQS = ['daily', 'weekly', 'monthly', 'yearly'] as const;

/** Alias kept for components that receive projects together with their archive state. */
export type ProjectWithActive = LifeProjectRow;

/** Generates a RFC 4122 v4 UUID in the browser; falls back to getRandomValues outside secure contexts. */
export function generateClientUuid(): string {
  if (typeof crypto === 'undefined') return '';
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  if (typeof crypto.getRandomValues !== 'function') return '';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function formatDueDate(date: string | null): string {
  return date ? date : 'Без дати';
}

export function priorityLabel(priority: number): string {
  return PRIORITY_LABELS[priority] ?? String(priority);
}

export function formatRecurrenceLabel(rule: RecurrenceRule | null): string | null {
  if (!rule) return null;
  const base = RECURRENCE_LABELS[rule.freq] ?? rule.freq;
  return rule.interval > 1 ? `${base} · кожні ${rule.interval}` : base;
}

/** Formats a UTC ISO instant as DD.MM.YYYY HH:mm in the profile timezone; empty string when missing/invalid. */
export function formatZonedDateTime(iso: string | null, timezone: string): string {
  if (!iso) return '';
  return formatDateTimeInTimeZone(iso, timezone);
}

/** Formats a scheduled period in the profile timezone, e.g. «26.12.2026 09:00–10:30». */
export function formatTimeBlockRange(
  task: Pick<LifeTaskRow, 'scheduled_start' | 'scheduled_end'>,
  timezone: string,
): string {
  if (!task.scheduled_start || !task.scheduled_end) return '';
  const start = formatDateTimeInTimeZone(task.scheduled_start, timezone);
  const end = formatDateTimeInTimeZone(task.scheduled_end, timezone);
  if (!start || !end) return '';
  const startDay = start.slice(0, 10);
  const endDay = end.slice(0, 10);
  return startDay === endDay ? `${start}–${end.slice(11)}` : `${start}–${end}`;
}

/** Human readable date label for the Today header, derived from a YYYY-MM-DD calendar date. */
export function formatCalendarDateLabel(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  try {
    return new Intl.DateTimeFormat('uk-UA', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(year, month - 1, day, 12)));
  } catch {
    return date;
  }
}
