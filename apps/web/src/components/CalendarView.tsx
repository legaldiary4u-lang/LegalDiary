'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { fromISO, pad, today, toISO } from '@/lib/dates';
import { useDiary } from '@/lib/diary';
import { useApi } from '@/lib/workspace';

const HEAVY = 4; // hearings in a day considered "heavily booked"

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
        <button onClick={() => shift(-1)} aria-label="Previous month" className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700">←</button>
        <h1 className="min-w-44 text-center text-xl font-semibold">{new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h1>
        <button onClick={() => shift(1)} aria-label="Next month" className="rounded-md border border-stone-300 px-3 py-1.5 text-sm dark:border-stone-700">→</button>
      </div>
      <div className="mb-3 flex gap-4 text-xs text-stone-500">
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-emerald-200 align-middle dark:bg-emerald-900" />Free</span>
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-stone-200 align-middle dark:bg-stone-700" />Some hearings</span>
        <span><i className="mr-1 inline-block h-3 w-3 rounded bg-red-200 align-middle dark:bg-red-900" />Heavily booked ({HEAVY}+)</span>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-stone-500">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-1">{d}</div>)}
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const n = counts?.[d] ?? 0;
          const tone = counts === null ? 'bg-stone-100 dark:bg-stone-900' : n === 0 ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200' : n >= HEAVY ? 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200' : 'bg-stone-200 text-stone-900 dark:bg-stone-800 dark:text-stone-100';
          return (
            <button key={d} onClick={() => { setDate(d); router.push('/'); }} aria-label={`${d}: ${n} hearings`}
              className={`flex h-20 flex-col items-center justify-center rounded-md text-sm hover:ring-2 hover:ring-indigo-500 ${tone} ${d === t ? 'ring-2 ring-indigo-600' : ''} ${d < t ? 'opacity-60' : ''}`}>
              <span className="font-medium">{Number(d.slice(8))}</span>
              {counts !== null && n > 0 && <span className="text-xs">{n} hearing{n > 1 ? 's' : ''}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
