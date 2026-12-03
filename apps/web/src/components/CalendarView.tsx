'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { arrowBtn, errorCls, focusCls, headingCls } from '@/components/ui';
import { fromISO, pad, today, toISO } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi } from '@/lib/workspace';

const HEAVY = 4; // hearings in a day considered "heavily booked"

/** A day's fill by how booked it is. A past day is paler with quieter text, not see-through, so it stays readable. */
const TONE = {
  loading: { now: 'bg-secondary', past: 'bg-secondary' },
  free: { now: 'bg-success-soft text-success', past: 'bg-success-soft/50 text-fg-muted' },
  busy: { now: 'bg-secondary-hover text-fg', past: 'bg-secondary-hover/50 text-fg-muted' },
  heavy: { now: 'bg-danger-soft text-danger', past: 'bg-danger-soft/50 text-fg-muted' },
};

export function CalendarView() {
  const { date, setDate, version } = useDiary();
  const api = useApi();
  const router = useRouter();
  const [cursor, setCursor] = useState(() => { const d = fromISO(date); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const month = `${cursor.y}-${pad(cursor.m + 1)}`;

  useEffect(() => {
    let live = true;
    api<{ date: string; count: number }[]>(`/hearings/calendar?month=${month}`)
      .then((r) => live && (setCounts(Object.fromEntries(r.map((x) => [x.date, x.count]))), setError('')))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [api, month, version]);

  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const lead = (first.getDay() + 6) % 7; // week starts Monday
    const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => toISO(new Date(cursor.y, cursor.m, i + 1)))] as (string | null)[];
  }, [cursor]);

  const shift = (n: number) => { setCounts(null); const d = new Date(cursor.y, cursor.m + n, 1); setCursor({ y: d.getFullYear(), m: d.getMonth() }); };
  const t = today();

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <button onClick={() => shift(-1)} aria-label="Previous month" className={arrowBtn}>←</button>
        <h1 className={`min-w-44 text-center text-xl ${headingCls}`}>{new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h1>
        <button onClick={() => shift(1)} aria-label="Next month" className={arrowBtn}>→</button>
      </div>
      <div className="mb-3 flex gap-4 text-xs text-fg-muted">
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-success-soft align-middle inset-ring inset-ring-success" />Free</span>
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-secondary-hover align-middle inset-ring inset-ring-line-control" />Some hearings</span>
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-danger-soft align-middle inset-ring inset-ring-danger" />Heavily booked ({HEAVY}+)</span>
      </div>
      {error && <p role="alert" className={`mb-3 ${errorCls}`}>{error}</p>}
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-fg-muted">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-1">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const n = counts?.[d] ?? 0;
          const booked = counts === null ? 'loading' : n === 0 ? 'free' : n >= HEAVY ? 'heavy' : 'busy';
          const tone = TONE[booked][d < t ? 'past' : 'now'];
          return (
            <button key={d} onClick={() => { setDate(d); router.push('/'); }} aria-label={`${d}: ${n} hearings`}
              aria-current={d === t ? 'date' : undefined}
              className={`flex h-16 min-w-0 flex-col items-center justify-center rounded-md text-sm transition hover:shadow-md hover:inset-ring-2 hover:inset-ring-line-control sm:h-20 ${focusCls} ${tone}`}>
              {/* Today is a filled circle, so it cannot be mistaken for the focus ring. */}
              <span className={d === t ? 'flex size-7 items-center justify-center rounded-full bg-primary font-semibold text-on-primary' : 'font-medium'}>{Number(d.slice(8))}</span>
              {/* A phone cell has room for the number only; the full count is in the label above. */}
              {counts !== null && n > 0 && (
                <span className="rounded-full bg-surface px-1.5 text-xs font-semibold sm:px-1 lg:px-2">
                  {n}<span className="hidden sm:inline"> hearing{n > 1 ? 's' : ''}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
