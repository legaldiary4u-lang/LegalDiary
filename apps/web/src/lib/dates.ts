export const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISO(new Date());
export const fromISO = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = fromISO(s); d.setDate(d.getDate() + n); return toISO(d); };
export const fmtDay = (s: string) => fromISO(s.slice(0, 10)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
/** A stored UTC timestamp, shown in Indian time. */
export const fmtStamp = (s: string) => new Date(s).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const SESSION_LABEL = { UNSPECIFIED: '', MORNING: 'Morning', AFTERNOON: 'Afternoon' } as const;
/** The session and time of a hearing, or an empty string when it has neither. */
export const fmtSlot = (session: keyof typeof SESSION_LABEL, time: string | null) =>
  [SESSION_LABEL[session], time].filter(Boolean).join(' · ');
export const fmtLong = (s: string) => fromISO(s).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const relative = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' });
/** How long ago a stored UTC timestamp was, for the last 7 days; the exact date and time after that. */
export const relativeTime = (s: string, now = Date.now()) => {
  const seconds = Math.floor((now - new Date(s).getTime()) / 1000);
  // A stamp slightly ahead of this device's clock is "just now", not "in a minute".
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return relative.format(-Math.floor(seconds / 60), 'minute');
  if (seconds < 86_400) return relative.format(-Math.floor(seconds / 3600), 'hour');
  if (seconds < 7 * 86_400) return relative.format(-Math.floor(seconds / 86_400), 'day');
  return fmtStamp(s);
};
