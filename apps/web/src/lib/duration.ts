/**
 * Durations are stored as seconds but nobody thinks in seconds. A threshold of
 * "7 days" must not be typed, read back, or reasoned about as 604800.
 */
export type DurationUnit = 'minutes' | 'hours' | 'days';

export const UNIT_SECONDS: Record<DurationUnit, number> = {
  minutes: 60,
  hours: 3600,
  days: 86400,
};

/**
 * Split seconds into the largest unit that divides it exactly, so a stored
 * 604800 comes back as 7 days rather than 168 hours or 10080 minutes.
 * Non-exact values fall back to the largest unit that keeps the number whole.
 */
export function splitDuration(totalSeconds: number): { value: number; unit: DurationUnit } {
  for (const unit of ['days', 'hours', 'minutes'] as const) {
    const s = UNIT_SECONDS[unit];
    if (totalSeconds % s === 0 && totalSeconds >= s) return { value: totalSeconds / s, unit };
  }
  // Below a minute, or not divisible: show minutes, rounded up so a threshold
  // is never displayed as smaller than it really is.
  return { value: Math.max(1, Math.ceil(totalSeconds / 60)), unit: 'minutes' };
}

export function toSeconds(value: number, unit: DurationUnit): number {
  return Math.round(value * UNIT_SECONDS[unit]);
}

/** "7 days", "1 day", "30 minutes" — for prose, not inputs. */
export function formatDuration(totalSeconds: number): string {
  const { value, unit } = splitDuration(totalSeconds);
  return `${value} ${value === 1 ? unit.replace(/s$/, '') : unit}`;
}
