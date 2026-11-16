// Turn clock. The server enforces it (supabase/functions/turn-timeout, which
// mirrors TURN_SECONDS); clients only count down and report an overdue turn.
export const TURN_SECONDS = 30;

// How long past zero a client waits before reporting — covers network lag,
// so the server's own clock has run out by the time the report lands
export const TIMEOUT_REPORT_DELAY_MS = 1500;

// Whole seconds left on a turn that started at `startedAt` (ms epoch)
export function turnSecondsLeft(startedAt: number, now: number): number {
  return Math.max(0, Math.ceil((startedAt + TURN_SECONDS * 1000 - now) / 1000));
}

export function isTurnOverdue(startedAt: number, now: number): boolean {
  return now >= startedAt + TURN_SECONDS * 1000 + TIMEOUT_REPORT_DELAY_MS;
}
