import type { HearingSession } from '../database/enums.js';

/** Courts break for lunch: a hearing timed from here on belongs to the afternoon. */
export const AFTERNOON_FROM = '13:30';

/** What decides whether two bookings of one lawyer clash. */
export interface Booking {
  date: string; // "YYYY-MM-DD"
  court: string;
  session?: HearingSession | null;
  time?: string | null; // "HH:mm"
}

export type HalfDay = 'MORNING' | 'AFTERNOON';
/** POSSIBLE: at least one of the two has neither a time nor a session. */
export type Certainty = 'CONFIRMED' | 'POSSIBLE';

/** The half day a booking falls in, or null when nothing says. A time wins over the session. */
export function halfDayOf({ time, session }: Pick<Booking, 'time' | 'session'>): HalfDay | null {
  if (time) return time < AFTERNOON_FROM ? 'MORNING' : 'AFTERNOON';
  return session === 'MORNING' || session === 'AFTERNOON' ? session : null;
}

/** Free text as compared: letter case, punctuation and spacing make no difference. */
export function normaliseText(value: string): string {
  const text = value.normalize('NFKC').toLowerCase();
  // Combining marks are kept: in Indian scripts they are the vowels.
  return text.replace(/[^\p{L}\p{M}\p{N}]+/gu, '') || text.trim();
}

/** How certainly two bookings of the same lawyer clash, or null when they do not. */
export function clash(a: Booking, b: Booking): Certainty | null {
  if (a.date !== b.date || normaliseText(a.court) === normaliseText(b.court)) return null;
  const first = halfDayOf(a);
  const second = halfDayOf(b);
  if (!first || !second) return 'POSSIBLE';
  return first === second ? 'CONFIRMED' : null;
}
