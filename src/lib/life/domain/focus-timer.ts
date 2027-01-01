const MAX_LOGGED_MINUTES = 10080;

/**
 * Computes real elapsed minutes when a focus timer completes or is stopped early.
 * Returns 0 if fewer than 30 seconds elapsed (prevents accidental 1-second logs),
 * otherwise rounds to the nearest whole minute >= 1.
 */
export function computeElapsedTimerMinutes(
  totalSeconds: number,
  remainingSeconds: number,
): number {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return 0;
  const clampedRemaining = Math.max(0, Math.min(totalSeconds, remainingSeconds));
  const elapsedSeconds = totalSeconds - clampedRemaining;
  if (elapsedSeconds < 30) return 0;
  return Math.max(1, Math.round(elapsedSeconds / 60));
}

export function clampLoggedMinutes(current: number, delta: number): number {
  const base = Number.isFinite(current) ? Math.round(current) : 0;
  const diff = Number.isFinite(delta) ? Math.round(delta) : 0;
  return Math.max(0, Math.min(MAX_LOGGED_MINUTES, base + diff));
}
