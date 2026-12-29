import { zonedDateParts } from './dates';

export const defaultEveningWindow = { start: '18:00', end: '22:00' };
export type EveningWindow = typeof defaultEveningWindow;

export function isEveningWindow(window: EveningWindow): boolean {
  const time = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
  return time.test(window.start) && time.test(window.end) && window.start < window.end;
}

export function inEveningWindow(now: Date, timezone: string, window: EveningWindow): boolean {
  const { hour, minute } = zonedDateParts(now, timezone);
  const time = [hour, minute].map((part) => String(part).padStart(2, '0')).join(':');
  return window.start <= time && time < window.end;
}
